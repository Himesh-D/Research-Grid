"""CSV validator, profiler, and deterministic preprocessing pipeline (STAT-01).

Preserves raw uploaded CSV files untouched, detects delimiter, decimal separator,
encoding, trailing empty columns/rows, dataset-specific missing-value sentinels,
duplicates, constant columns, and IQR outliers, and writes a cleaned CSV with a
full immutable `PreprocessingStep` audit trail and exact dimension metadata.
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from app.schemas import (
    AgentId,
    ChartSeries,
    ColumnProfile,
    DataResult,
    DatasetProfile,
    DatasetSourceType,
    PreprocessingStep,
    SeverityLevel,
    WarningRecord,
)

DEFAULT_SENTINEL_STRINGS = ("NA", "N/A", "na", "n/a", "null", "NULL", "None", "?")
DEFAULT_NUMERIC_SENTINELS = (-999, -9999)
_DECIMAL_COMMA_RE = re.compile(r"^[+-]?\d+,\d+$")
_AIR_QUALITY_COLUMNS = {"PT08.S1(CO)", "C6H6(GT)", "T", "RH", "AH"}


class DatasetValidationError(ValueError):
    """Raised when an input CSV file is missing, empty, or malformed."""


def compute_sha256(file_path: Path) -> str:
    """Compute SHA-256 hex digest of a dataset file for reproducibility."""
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _detect_encoding(file_path: Path) -> str:
    """Detect readable text encoding cleanly without silently dropping data."""
    raw = file_path.read_bytes()[:65536]
    if raw.startswith(b"\xef\xbb\xbf"):
        return "utf-8-sig"
    for enc in ("utf-8", "latin-1"):
        try:
            raw.decode(enc)
            return enc
        except UnicodeDecodeError:
            continue
    return "latin-1"


def _detect_delimiter(file_path: Path, encoding: str = "utf-8") -> str:
    """Detect comma, semicolon, or tab delimiter from the first non-empty line."""
    try:
        with file_path.open("r", encoding=encoding, errors="replace") as fh:
            for line in fh:
                if line.strip():
                    counts = {
                        ";": line.count(";"),
                        ",": line.count(","),
                        "\t": line.count("\t"),
                    }
                    best = max(counts, key=counts.get)  # type: ignore[arg-type]
                    return best if counts[best] > 0 else ","
    except OSError as exc:
        raise DatasetValidationError(f"Unable to read dataset file: {exc}") from exc
    return ","


def _detect_decimal_separator(
    file_path: Path,
    delimiter: str,
    encoding: str = "utf-8",
) -> str:
    """Detect European decimal comma (',') when field delimiter is not comma."""
    if delimiter == ",":
        return "."
    decimal_comma_hits = 0
    decimal_dot_hits = 0
    sample_lines: list[str] = []
    try:
        with file_path.open("r", encoding=encoding, errors="replace") as fh:
            for line in fh:
                stripped = line.strip()
                if not stripped:
                    continue
                sample_lines.append(stripped)
                if len(sample_lines) >= 25:
                    break
    except OSError:
        return "."

    dot_re = re.compile(r"^[+-]?\d+\.\d+$")
    for line in sample_lines[1:]:
        for cell in line.split(delimiter):
            token = cell.strip().strip('"')
            if not token:
                continue
            if _DECIMAL_COMMA_RE.match(token):
                decimal_comma_hits += 1
            elif dot_re.match(token):
                decimal_dot_hits += 1
    return "," if decimal_comma_hits > 0 and decimal_comma_hits >= decimal_dot_hits else "."


def _should_treat_minus_200_as_missing(
    filename: str,
    columns: list[str],
    dataset_context: str | None = None,
    explicit_sentinels: list[float | int | str] | None = None,
) -> bool:
    """Only treat -200 as missing when supported by explicit config, context, or provenance."""
    if explicit_sentinels is not None:
        return any(str(v).strip() in ("-200", "-200.0", "-200,0") for v in explicit_sentinels)
    if dataset_context:
        lower = dataset_context.lower()
        if "-200" in lower and ("missing" in lower or "null" in lower or "nan" in lower or "sentinel" in lower):
            return True
    fname_lower = filename.lower()
    col_set = set(columns)
    if (
        "airquality" in fname_lower
        or "air_quality" in fname_lower
        or len(_AIR_QUALITY_COLUMNS.intersection(col_set)) >= 4
    ):
        return True
    return False


def _coerce_decimal_comma_columns(df: pd.DataFrame) -> list[str]:
    """Convert string columns that clearly represent decimal-comma numbers into float64."""
    converted: list[str] = []
    for col in df.columns:
        series = df[col]
        if pd.api.types.is_numeric_dtype(series):
            continue
        non_null = series.dropna().astype(str).str.strip()
        non_null = non_null[non_null != ""]
        if non_null.empty:
            continue
        sample = non_null.head(200)
        comma_matches = sample.str.match(r"^[+-]?\d+(,\d+)?$").sum()
        has_comma = sample.str.contains(",", regex=False).any()
        if has_comma and (comma_matches / len(sample)) >= 0.85:
            normalized = series.astype(str).str.strip().str.replace(",", ".", regex=False)
            coerced = pd.to_numeric(normalized, errors="coerce")
            if coerced.notna().sum() >= max(1, int(0.85 * len(non_null))):
                df[col] = coerced
                converted.append(str(col))
    return converted


def _safe_float(value: Any) -> float | None:
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    return f if np.isfinite(f) else None


def _profile_dataframe(
    df: pd.DataFrame,
    *,
    filename: str,
    source_type: DatasetSourceType,
    sha256_hash: str | None,
    sentinel_codes_detected: list[str],
    warnings: list[str],
    original_row_count: int | None = None,
    original_col_count: int | None = None,
    parsed_row_count: int | None = None,
    parsed_col_count: int | None = None,
    rows_removed: int = 0,
    cols_removed: int = 0,
    removed_columns: list[str] | None = None,
    delimiter: str | None = None,
    decimal_separator: str | None = None,
    encoding: str | None = None,
    dataset_version: int = 1,
    column_mapping: dict[str, str] | None = None,
) -> tuple[DatasetProfile, dict[str, int]]:
    row_count = int(len(df))
    col_count = int(len(df.columns))
    dup_count = int(df.duplicated().sum()) if row_count > 0 else 0
    columns: list[ColumnProfile] = []
    outlier_summary: dict[str, int] = {}

    for col in df.columns:
        series = df[col]
        missing = int(series.isna().sum())
        non_null = row_count - missing
        missing_ratio = float(missing / row_count) if row_count > 0 else 0.0
        unique = int(series.nunique(dropna=True))
        is_constant = unique <= 1
        samples = [
            (None if pd.isna(v) else (v.item() if hasattr(v, "item") else v))
            for v in series.dropna().head(5).tolist()
        ]

        numeric_summary: dict[str, float | None] | None = None
        if pd.api.types.is_numeric_dtype(series) and non_null > 0:
            clean = series.dropna().astype(float)
            q1 = float(clean.quantile(0.25))
            q3 = float(clean.quantile(0.75))
            iqr = q3 - q1
            if iqr > 0:
                lower_fence = q1 - 1.5 * iqr
                upper_fence = q3 + 1.5 * iqr
                outlier_count = int(((clean < lower_fence) | (clean > upper_fence)).sum())
                if outlier_count > 0:
                    outlier_summary[str(col)] = outlier_count
            numeric_summary = {
                "mean": _safe_float(clean.mean()),
                "std": _safe_float(clean.std(ddof=1)) if len(clean) > 1 else None,
                "min": _safe_float(clean.min()),
                "q1": _safe_float(q1),
                "median": _safe_float(clean.median()),
                "q3": _safe_float(q3),
                "max": _safe_float(clean.max()),
            }

        columns.append(
            ColumnProfile(
                name=str(col),
                dtype=str(series.dtype),
                non_null_count=non_null,
                missing_count=missing,
                missing_ratio=min(1.0, max(0.0, missing_ratio)),
                unique_count=unique,
                is_constant=is_constant,
                sample_values=samples,
                numeric_summary=numeric_summary,
            )
        )

    profile = DatasetProfile(
        filename=filename,
        source_type=source_type,
        sha256_hash=sha256_hash,
        row_count=row_count,
        col_count=col_count,
        original_row_count=original_row_count if original_row_count is not None else row_count,
        original_col_count=original_col_count if original_col_count is not None else col_count,
        parsed_row_count=parsed_row_count if parsed_row_count is not None else row_count,
        parsed_col_count=parsed_col_count if parsed_col_count is not None else col_count,
        rows_removed=rows_removed,
        cols_removed=cols_removed,
        removed_columns=removed_columns or [],
        delimiter=delimiter,
        decimal_separator=decimal_separator,
        encoding=encoding,
        dataset_version=dataset_version,
        column_mapping=column_mapping or {str(c): str(c) for c in df.columns},
        duplicate_row_count=dup_count,
        columns=columns,
        sentinel_codes_detected=sentinel_codes_detected,
        outlier_summary=outlier_summary,
        warnings=warnings,
    )
    return profile, outlier_summary


def load_and_profile_csv(
    csv_path: str | Path,
    *,
    source_type: DatasetSourceType = DatasetSourceType.UPLOADED_CSV,
    max_rows: int | None = None,
) -> tuple[pd.DataFrame, DatasetProfile]:
    """Read, validate, and profile a CSV file without altering the raw file."""
    path = Path(csv_path)
    if not path.exists() or not path.is_file():
        raise DatasetValidationError(f"Dataset file not found: {path}")
    if path.stat().st_size == 0:
        raise DatasetValidationError(f"Dataset file is empty: {path.name}")
    if path.suffix.lower() != ".csv":
        raise DatasetValidationError(f"Only .csv datasets are supported (got {path.suffix}).")

    encoding = _detect_encoding(path)
    delimiter = _detect_delimiter(path, encoding=encoding)
    decimal_sep = _detect_decimal_separator(path, delimiter=delimiter, encoding=encoding)
    try:
        df = pd.read_csv(
            path,
            sep=delimiter,
            decimal=decimal_sep,
            encoding=encoding,
            na_values=list(DEFAULT_SENTINEL_STRINGS),
            nrows=max_rows,
        )
    except Exception as exc:
        raise DatasetValidationError(f"Malformed CSV '{path.name}': {exc}") from exc

    if df.empty or len(df.columns) == 0:
        raise DatasetValidationError(f"Dataset '{path.name}' contains no usable rows or columns.")

    original_rows, original_cols = int(len(df)), int(len(df.columns))
    col_mapping = {str(c): str(c).strip() for c in df.columns}
    df.columns = [str(c).strip() for c in df.columns]

    # If pandas left decimal-comma strings unconverted, normalize them safely.
    if decimal_sep == ",":
        _coerce_decimal_comma_columns(df)

    sha256 = compute_sha256(path)
    warnings: list[str] = []
    if source_type == DatasetSourceType.SYNTHETIC:
        warnings.append("SYNTHETIC dataset — must not be presented as real-world evidence.")
    if decimal_sep == ",":
        warnings.append("Detected European decimal comma (',') format; parsed numeric columns accordingly.")

    empty_unnamed = [
        str(c) for c in df.columns if str(c).startswith("Unnamed:") and df[c].isna().all()
    ]
    if empty_unnamed:
        warnings.append(f"Detected {len(empty_unnamed)} completely empty trailing column(s): {', '.join(empty_unnamed)}.")
    empty_row_count = int(df.isna().all(axis=1).sum())
    if empty_row_count > 0:
        warnings.append(f"Detected {empty_row_count} completely empty row(s).")

    profile, _ = _profile_dataframe(
        df,
        filename=path.name,
        source_type=source_type,
        sha256_hash=sha256,
        sentinel_codes_detected=[],
        warnings=warnings,
        original_row_count=original_rows,
        original_col_count=original_cols,
        parsed_row_count=original_rows,
        parsed_col_count=original_cols,
        delimiter=delimiter,
        decimal_separator=decimal_sep,
        encoding=encoding,
        column_mapping=col_mapping,
    )
    return df, profile


def _build_eda_charts(df: pd.DataFrame, profile: DatasetProfile) -> list[ChartSeries]:
    missing_rows = [
        {"column": c.name, "missing_count": c.missing_count, "missing_pct": round(c.missing_ratio * 100, 2)}
        for c in profile.columns
    ]
    return [
        ChartSeries(
            chart_id="eda_missingness",
            title="Missing Values by Column",
            chart_type="bar",
            x_label="Column",
            y_label="Missing Count",
            data=missing_rows,
        )
    ]


def prepare_dataset(
    csv_path: str | Path,
    *,
    cleaned_output_path: str | Path | None = None,
    source_type: DatasetSourceType = DatasetSourceType.UPLOADED_CSV,
    replace_numeric_sentinels: bool = True,
    drop_duplicates: bool = True,
    dataset_context: str | None = None,
    sentinel_values: list[float | int | str] | None = None,
    dataset_version: int = 1,
) -> DataResult:
    """Validate, clean deterministically, profile, and optionally save cleaned CSV."""
    raw_df, raw_profile = load_and_profile_csv(csv_path, source_type=source_type)
    path = Path(csv_path)
    sha256 = compute_sha256(path)

    df = raw_df.copy()
    original_rows = int(len(raw_df))
    original_cols = int(len(raw_df.columns))
    history: list[PreprocessingStep] = []
    warning_records: list[WarningRecord] = []
    profile_warnings: list[str] = []
    sentinels_detected: list[str] = []
    removed_columns: list[str] = []

    if source_type == DatasetSourceType.SYNTHETIC:
        msg = "Dataset is SYNTHETIC and must never be presented as real-world evidence."
        profile_warnings.append(msg)
        warning_records.append(
            WarningRecord(
                agent_id=AgentId.DATA,
                code="SYNTHETIC_DATASET",
                message=msg,
                severity=SeverityLevel.INFO,
            )
        )

    if raw_profile.decimal_separator == ",":
        history.append(
            PreprocessingStep(
                step_name="detect_decimal_separator",
                description="Detected European decimal comma (',') and parsed numeric fields as floats.",
                parameters={
                    "delimiter": raw_profile.delimiter,
                    "decimal_separator": raw_profile.decimal_separator,
                    "encoding": raw_profile.encoding,
                },
            )
        )

    # Extra safety: coerce any remaining decimal-comma string columns before sentinel checks.
    extra_converted = _coerce_decimal_comma_columns(df)
    if extra_converted:
        history.append(
            PreprocessingStep(
                step_name="convert_decimal_comma_columns",
                description=f"Converted {len(extra_converted)} decimal-comma column(s) to numeric.",
                columns_affected=extra_converted,
            )
        )

    # Drop completely empty trailing unnamed columns
    empty_unnamed = [
        str(c) for c in df.columns if str(c).startswith("Unnamed:") and df[c].isna().all()
    ]
    if empty_unnamed:
        df = df.drop(columns=empty_unnamed)
        removed_columns.extend(empty_unnamed)
        history.append(
            PreprocessingStep(
                step_name="drop_empty_unnamed_columns",
                description=f"Removed {len(empty_unnamed)} completely empty trailing column(s).",
                columns_affected=empty_unnamed,
            )
        )

    # Drop completely empty rows (e.g. trailing ';;;;;;;;;;;;;;;;' lines)
    before_empty_rows = len(df)
    df = df.dropna(how="all").reset_index(drop=True)
    removed_empty_rows = before_empty_rows - len(df)
    if removed_empty_rows > 0:
        history.append(
            PreprocessingStep(
                step_name="drop_empty_rows",
                description=f"Removed {removed_empty_rows} completely empty row(s).",
                rows_affected=removed_empty_rows,
            )
        )

    # Dataset-aware numeric sentinel replacement
    if replace_numeric_sentinels:
        sentinels_to_use: list[float | int] = list(DEFAULT_NUMERIC_SENTINELS)
        if _should_treat_minus_200_as_missing(
            path.name,
            [str(c) for c in df.columns],
            dataset_context=dataset_context,
            explicit_sentinels=sentinel_values,
        ):
            sentinels_to_use.insert(0, -200)
        if sentinel_values:
            for sv in sentinel_values:
                try:
                    num_sv = float(str(sv).replace(",", "."))
                    if num_sv not in sentinels_to_use:
                        sentinels_to_use.append(num_sv)
                except ValueError:
                    continue

        affected_cols: list[str] = []
        total_replaced = 0
        for col in df.columns:
            if pd.api.types.is_numeric_dtype(df[col]):
                mask = df[col].isin(sentinels_to_use)
                count = int(mask.sum())
                if count > 0:
                    matched_vals = sorted({str(v) for v in df.loc[mask, col].unique().tolist()})
                    sentinels_detected.extend(matched_vals)
                    df.loc[mask, col] = np.nan
                    affected_cols.append(str(col))
                    total_replaced += count
        if total_replaced > 0:
            sentinels_detected = sorted(set(sentinels_detected))
            history.append(
                PreprocessingStep(
                    step_name="replace_numeric_sentinels",
                    description=f"Replaced {total_replaced} sentinel value(s) with NaN.",
                    columns_affected=affected_cols,
                    rows_affected=total_replaced,
                    parameters={"sentinels": sentinels_to_use},
                )
            )
            warning_records.append(
                WarningRecord(
                    agent_id=AgentId.DATA,
                    code="SENTINEL_CODES_REPLACED",
                    message=f"Replaced numeric sentinel code(s) {sentinels_detected} with NaN.",
                    severity=SeverityLevel.WARNING,
                )
            )

    # Drop exact duplicate rows (raw file stays intact)
    if drop_duplicates:
        before = len(df)
        df = df.drop_duplicates().reset_index(drop=True)
        removed = before - len(df)
        if removed > 0:
            history.append(
                PreprocessingStep(
                    step_name="drop_exact_duplicates",
                    description=f"Removed {removed} exact duplicate row(s).",
                    columns_affected=[str(c) for c in df.columns],
                    rows_affected=removed,
                )
            )

    cleaned_ref: str | None = None
    if cleaned_output_path is not None:
        out_path = Path(cleaned_output_path)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(out_path, index=False)
        cleaned_ref = str(out_path)
        history.append(
            PreprocessingStep(
                step_name="write_cleaned_csv",
                description=f"Persisted cleaned dataset v{dataset_version} to {out_path.name}.",
                rows_affected=len(df),
            )
        )

    total_rows_removed = original_rows - int(len(df))
    total_cols_removed = original_cols - int(len(df.columns))

    profile, _ = _profile_dataframe(
        df,
        filename=path.name,
        source_type=source_type,
        sha256_hash=sha256,
        sentinel_codes_detected=sentinels_detected,
        warnings=profile_warnings,
        original_row_count=original_rows,
        original_col_count=original_cols,
        parsed_row_count=original_rows,
        parsed_col_count=original_cols,
        rows_removed=max(0, total_rows_removed),
        cols_removed=max(0, total_cols_removed),
        removed_columns=removed_columns,
        delimiter=raw_profile.delimiter,
        decimal_separator=raw_profile.decimal_separator,
        encoding=raw_profile.encoding,
        dataset_version=dataset_version,
        column_mapping=raw_profile.column_mapping,
    )

    constant_cols = [c.name for c in profile.columns if c.is_constant]
    if constant_cols:
        warning_records.append(
            WarningRecord(
                agent_id=AgentId.DATA,
                code="CONSTANT_COLUMNS_DETECTED",
                message=f"Constant column(s) detected: {', '.join(constant_cols)}.",
                severity=SeverityLevel.WARNING,
                details={"columns": constant_cols},
            )
        )

    charts = _build_eda_charts(df, profile)
    return DataResult(
        dataset_profile=profile,
        cleaned_dataset_ref=cleaned_ref,
        preprocessing_history=history,
        chart_data=charts,
        warnings=warning_records,
    )
