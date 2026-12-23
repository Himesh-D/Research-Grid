"""Regression tests for Air Quality root-cause fix, preflight, and recovery controller."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from app.database import ResearchDatabase
from app.graph.recovery import classify_exception, decide_recovery
from app.schemas import (
    AgentId,
    DatasetSourceType,
    ErrorCategory,
    SessionStatus,
    StatisticalMethodId,
    create_initial_state,
)
from app.services.statistics.data_prep import prepare_dataset
from app.services.statistics.preflight import validate_method_preflight
from app.services.statistics.registry import execute_statistical_method

AIR_QUALITY_RAW = Path(
    "data/storage/sessions/dataset-4e9ee4ca-68c6-4991-9cdc-10425ed928f4/raw/AirQualityUCI.csv"
)


def test_air_quality_real_csv_ingestion_and_stats(tmp_path: Path) -> None:
    if not AIR_QUALITY_RAW.is_file():
        pytest.skip("Original AirQualityUCI.csv not present in local storage.")

    cleaned = tmp_path / "cleaned.csv"
    result = prepare_dataset(
        AIR_QUALITY_RAW,
        cleaned_output_path=cleaned,
        source_type=DatasetSourceType.UPLOADED_CSV,
        dataset_context="Treat -200 as missing data. Handle semicolon delimiters and decimal commas.",
    )
    prof = result.dataset_profile
    assert prof.delimiter == ";"
    assert prof.decimal_separator == ","
    assert prof.original_row_count == 9471
    assert prof.original_col_count == 17
    assert prof.row_count == 9357
    assert prof.col_count == 15
    assert "Unnamed: 15" in prof.removed_columns
    assert "Unnamed: 16" in prof.removed_columns
    assert any("-200" in s for s in prof.sentinel_codes_detected)

    df = pd.read_csv(cleaned)
    for col in ("T", "C6H6(GT)", "RH", "AH"):
        assert pd.api.types.is_numeric_dtype(df[col]), f"{col} should be numeric"

    sp_pre = validate_method_preflight(
        StatisticalMethodId.SPEARMAN_CORRELATION,
        df,
        {"x": "T", "y": "C6H6(GT)", "alpha": 0.05, "alternative": "two-sided"},
    )
    assert sp_pre.valid
    assert sp_pre.usable_sample_size == 8991

    sp_res, _, _ = execute_statistical_method(
        StatisticalMethodId.SPEARMAN_CORRELATION,
        df,
        {"x": "T", "y": "C6H6(GT)", "alpha": 0.05, "alternative": "two-sided"},
    )
    assert sp_res.sample_size == 8991
    assert sp_res.statistic_value is not None

    mlr_res, mlr_assump, mlr_metrics = execute_statistical_method(
        StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION,
        df,
        {"x": ["T", "RH", "AH"], "y": "C6H6(GT)", "alpha": 0.05},
    )
    assert mlr_res.sample_size == 8991
    assert mlr_metrics is not None and mlr_metrics.r_squared is not None
    assert any(a.test_name == "Durbin-Watson" for a in mlr_assump)


def test_minus_200_not_replaced_in_arbitrary_csv(tmp_path: Path) -> None:
    csv_file = tmp_path / "custom_balance.csv"
    csv_file.write_text("id,balance,score\n1,-200,80\n2,150,90\n3,300,95\n", encoding="utf-8")
    cleaned = tmp_path / "cleaned.csv"
    result = prepare_dataset(csv_file, cleaned_output_path=cleaned)
    df = pd.read_csv(cleaned)
    assert len(df) == 3
    assert df.loc[0, "balance"] == -200
    assert result.dataset_profile.sentinel_codes_detected == []


def test_preflight_detects_decimal_comma_string_columns() -> None:
    df = pd.DataFrame(
        {
            "T": ["13,6", "13,3", "11,9", "11,0"],
            "C6H6(GT)": ["11,9", "9,4", "9,0", "9,2"],
        }
    )
    res = validate_method_preflight(
        StatisticalMethodId.SPEARMAN_CORRELATION,
        df,
        {"x": "T", "y": "C6H6(GT)", "alpha": 0.05},
    )
    assert not res.valid
    assert res.issues[0].category == ErrorCategory.INVALID_NUMERIC_TYPE
    assert res.issues[0].error_code == "DECIMAL_COMMA_UNPARSED"


def test_recovery_controller_routing_and_budget() -> None:
    state = create_initial_state(research_question="Test recovery routing?")
    fail = classify_exception(
        session_id=state.session_id,
        agent_id=AgentId.EXPERIMENT,
        operation_id="preflight:spearman_correlation",
        error_code="DECIMAL_COMMA_UNPARSED",
        message="Column 'T' is stored as string with decimal-comma values.",
        affected_method="spearman_correlation",
        affected_columns=["T"],
    )
    assert fail.category == ErrorCategory.INVALID_NUMERIC_TYPE
    dec = decide_recovery(state, fail)
    assert dec.action == "reactivate_data"
    assert dec.target_agent == AgentId.DATA

    # Repeated identical deterministic failure must stop retrying
    state.recovery_budget.last_failure_fingerprints["experiment"] = dec.fingerprint
    dec2 = decide_recovery(state, fail)
    assert dec2.action == "diagnostic_report"
    assert dec2.exhausted is True


def test_database_migration_v2_and_failure_persistence(tmp_path: Path) -> None:
    db = ResearchDatabase(tmp_path / "test.db")
    assert db.ping()
    session = db.create_session(research_question="Persist failures?")
    state = create_initial_state(
        session_id=session["id"],
        research_question="Persist failures?",
    )
    state.session_status = SessionStatus.FAILED
    fail = classify_exception(
        session_id=session["id"],
        agent_id=AgentId.EXPERIMENT,
        operation_id="execute:spearman_correlation",
        error_code="INSUFFICIENT_SAMPLE_SIZE",
        message="Insufficient complete numeric observations (n=0, need >= 3).",
        affected_method="spearman_correlation",
    )
    state.failure_records.append(fail)
    db.save_state_checkpoint(state)
    rows = db.get_session_child_rows(session["id"], "failure_records")
    assert len(rows) == 1
    assert rows[0]["error_code"] == "INSUFFICIENT_SAMPLE_SIZE"
    db.close()
