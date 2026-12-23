"""CSV validator, profiler, and deterministic preprocessing pipeline (STAT-01).

Preserves raw uploaded CSV files untouched, detects sentinel missing values
(e.g., -200, '?', 'NA'), duplicates, constant columns, and IQR outliers, and
writes a cleaned CSV with a full immutable `PreprocessingStep` audit trail.
"""

from __future__ import annotations

import hashlib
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
DEFAULT_NUMERIC_SENTINELS = (-200, -999, -9999)


class DatasetValidationError(ValueError):
    """Raised when an input CSV file is missing, empty, or malformed."""


def compute_sha256(file_path: Path) -> str:
    """Compute SHA-256 hex digest of a dataset file for reproducibility."""
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _detect_delimiter(file_path: Path) -> str:
    """Detect comma vs semicolon delimiter from the first non-empty line."""
    try:
        with file_path.open("r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if line.strip():
                    return ";" if line.count(";") > line.count(",") else ","
    except OSError as exc:
        raise DatasetValidationError(f"Unable to read dataset file: {exc}") from exc
    return ","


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

    delimiter = _detect_delimiter(path)
    try:
        df = pd.read_csv(
            path,
            sep=delimiter,
            na_values=list(DEFAULT_SENTINEL_STRINGS),
            nrows=max_rows,
        )
    except Exception as exc:
        raise DatasetValidationError(f"Malformed CSV '{path.name}': {exc}") from exc

    if df.empty or len(df.columns) == 0:
        raise DatasetValidationError(f"Dataset '{path.name}' contains no usable rows or columns.")

    # Strip accidental whitespace from column names while preserving order
    df.columns = [str(c).strip() for c in df.columns]
    sha256 = compute_sha256(path)
    warnings: list[str] = []
    if source_type == DatasetSourceType.SYNTHETIC:
        warnings.append("SYNTHETIC dataset — must not be presented as real-world evidence.")

    profile, _ = _profile_dataframe(
        df,
        filename=path.name,
        source_type=source_type,
        sha256_hash=sha256,
        sentinel_codes_detected=[],
        warnings=warnings,
    )
    return df, profile


def _build_eda_charts(df: pd.DataFrame, profile: DatasetProfile) -> list[ChartSeries]:
    charts: list[ChartSeries] = []
    missing_rows = [
        {"column": c.name, "missing_count": c.missing_count, "missing_pct": round(c.missing_ratio * 100, 2)}
        for c in profile.columns
    ]
    charts.append(
        ChartSeries(
            chart_id="eda_missingness",
            title="Missing Values by Column",
            chart_type="bar",
            x_label="Column",
            y_label="Missing Count",
            data=missing_rows,
        )
    )
    return charts


def prepare_dataset(
    csv_path: str | Path,
    *,
    cleaned_output_path: str | Path | None = None,
    source_type: DatasetSourceType = DatasetSourceType.UPLOADED_CSV,
    replace_numeric_sentinels: bool = True,
    drop_duplicates: bool = True,
) -> DataResult:
    """Validate, clean deterministically, profile, and optionally save cleaned CSV."""
    raw_df, _ = load_and_profile_csv(csv_path, source_type=source_type)
    path = Path(csv_path)
    sha256 = compute_sha256(path)

    df = raw_df.copy()
    history: list[PreprocessingStep] = []
    warning_records: list[WarningRecord] = []
    profile_warnings: list[str] = []
    sentinels_detected: list[str] = []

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

    # Replace numeric sentinel codes (e.g., UCI Air Quality -200)
    if replace_numeric_sentinels:
        affected_cols: list[str] = []
        total_replaced = 0
        for col in df.columns:
            if pd.api.types.is_numeric_dtype(df[col]):
                mask = df[col].isin(DEFAULT_NUMERIC_SENTINELS)
                count = int(mask.sum())
                if count > 0:
                    matched_vals = sorted({str(v) for v in df.loc[mask, col].unique().tolist()})
                    sentinels_detected.extend(matched_vals)
                    df.loc[mask, col] = np.nan
                    affected_cols.append(col)
                    total_replaced += count
        if total_replaced > 0:
            sentinels_detected = sorted(set(sentinels_detected))
            history.append(
                PreprocessingStep(
                    step_name="replace_numeric_sentinels",
                    description=f"Replaced {total_replaced} sentinel value(s) with NaN.",
                    columns_affected=affected_cols,
                    rows_affected=total_replaced,
                    parameters={"sentinels": list(DEFAULT_NUMERIC_SENTINELS)},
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
                    columns_affected=list(df.columns),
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
                description=f"Persisted cleaned dataset to {out_path.name}.",
                rows_affected=len(df),
            )
        )

    profile, _ = _profile_dataframe(
        df,
        filename=path.name,
        source_type=source_type,
        sha256_hash=sha256,
        sentinel_codes_detected=sentinels_detected,
        warnings=profile_warnings,
    )

    # Flag constant columns explicitly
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
