"""Dataset upload, synthetic generation, and preview endpoints (API-02)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import APIRouter, File, Request, UploadFile

from app.core import APIError
from app.schemas import DatasetSourceType, SyntheticDatasetConfig, new_uuid, sanitize_json_numbers
from app.services.statistics import (
    DatasetValidationError,
    generate_synthetic_dataset,
    load_and_profile_csv,
)
from app.services.storage import StorageSecurityError, StorageValidationError

router = APIRouter(prefix="/api/v1/datasets", tags=["datasets"])


def _bounded_preview(path: Path, *, max_rows: int = 20) -> dict[str, Any]:
    df = pd.read_csv(path, nrows=max_rows)
    rows = sanitize_json_numbers(df.to_dict(orient="records"))
    return {
        "columns": list(df.columns),
        "rows": rows,
        "preview_row_count": len(rows),
    }


@router.post("/upload")
async def upload_dataset(request: Request, file: UploadFile = File(...)) -> dict[str, Any]:
    db = request.app.state.db
    storage = request.app.state.storage
    filename = file.filename or ""

    if Path(filename).suffix.lower() != ".csv":
        raise APIError(
            status_code=400,
            code="INVALID_DATASET",
            message="Only .csv files are supported for dataset upload.",
        )

    raw_bytes = await file.read()
    dataset_id = new_uuid()
    # Store unattached uploads under a dedicated staging session key until linked
    staging_key = f"dataset-{dataset_id}"

    try:
        saved_path, sha256_hash = storage.save_bytes(
            session_id=staging_key,
            subdir="raw",
            filename=filename,
            data=raw_bytes,
        )
    except (StorageSecurityError, StorageValidationError) as exc:
        status = 413 if "exceeds limit" in str(exc) else 400
        raise APIError(status_code=status, code="INVALID_DATASET", message=str(exc)) from exc

    try:
        df, profile = load_and_profile_csv(saved_path, source_type=DatasetSourceType.UPLOADED_CSV)
    except DatasetValidationError as exc:
        saved_path.unlink(missing_ok=True)
        raise APIError(status_code=400, code="INVALID_DATASET", message=str(exc)) from exc

    db.create_dataset(
        dataset_id=dataset_id,
        filename=filename,
        source_type=DatasetSourceType.UPLOADED_CSV,
        storage_path=str(saved_path),
        sha256_hash=sha256_hash,
        row_count=profile.row_count,
        col_count=profile.col_count,
        profile=profile.model_dump(),
    )

    preview = sanitize_json_numbers(df.head(20).to_dict(orient="records"))
    return {
        "dataset_id": dataset_id,
        "filename": filename,
        "source_type": DatasetSourceType.UPLOADED_CSV.value,
        "size_bytes": len(raw_bytes),
        "sha256_hash": sha256_hash,
        "preview": {
            "columns": list(df.columns),
            "rows": preview,
            "row_count": profile.row_count,
            "col_count": profile.col_count,
            "warnings": profile.warnings,
        },
    }


@router.post("/generate")
async def generate_dataset(request: Request, config: SyntheticDatasetConfig) -> dict[str, Any]:
    db = request.app.state.db
    storage = request.app.state.storage
    dataset_id = new_uuid()
    staging_key = f"dataset-{dataset_id}"
    filename = f"synthetic_{config.preset.value}_{config.random_seed}.csv"

    target_dir = storage.get_session_dir(staging_key, "raw")
    output_path = target_dir / filename
    try:
        out_path, source_type = generate_synthetic_dataset(config, output_path=output_path)
        _df, profile = load_and_profile_csv(out_path, source_type=source_type)
    except Exception as exc:
        raise APIError(
            status_code=400,
            code="SYNTHETIC_GENERATION_FAILED",
            message=f"Could not generate synthetic dataset: {exc}",
        ) from exc

    db.create_dataset(
        dataset_id=dataset_id,
        filename=filename,
        source_type=source_type,
        storage_path=str(out_path),
        sha256_hash=profile.sha256_hash,
        row_count=profile.row_count,
        col_count=profile.col_count,
        profile=profile.model_dump(),
    )

    preview = _bounded_preview(out_path)
    return {
        "dataset_id": dataset_id,
        "filename": filename,
        "source_type": DatasetSourceType.SYNTHETIC.value,
        "is_synthetic": True,
        "sha256_hash": profile.sha256_hash,
        "preview": {
            **preview,
            "row_count": profile.row_count,
            "col_count": profile.col_count,
            "warnings": profile.warnings,
        },
    }


@router.get("/{dataset_id}/preview")
async def preview_dataset(request: Request, dataset_id: str) -> dict[str, Any]:
    db = request.app.state.db
    dataset = db.get_dataset(dataset_id)
    if dataset is None:
        raise APIError(
            status_code=404,
            code="NOT_FOUND",
            message=f"Dataset '{dataset_id}' not found.",
        )

    path = Path(dataset["storage_path"])
    if not path.is_file():
        raise APIError(
            status_code=404,
            code="NOT_FOUND",
            message="Dataset file is no longer available on disk.",
        )

    profile = json.loads(dataset["profile_json"]) if dataset.get("profile_json") else {}
    preview = _bounded_preview(path)
    return {
        "dataset_id": dataset_id,
        "filename": dataset["filename"],
        "source_type": dataset["source_type"],
        "columns": preview["columns"],
        "rows": preview["rows"],
        "row_count": dataset["row_count"],
        "col_count": dataset["col_count"],
        "warnings": profile.get("warnings", []),
        "profile": profile,
    }
