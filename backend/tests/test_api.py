"""Integration tests for FastAPI REST & SSE endpoints (API-01..03, SSE-01)."""

from __future__ import annotations

import tempfile
import time
from pathlib import Path

from fastapi.testclient import TestClient

from app.core import AppSettings
from app.main import create_app
from app.schemas import (
    AgentId,
    AnalysisPlan,
    CriticDecision,
    CriticReview,
    HypothesisSpec,
    LLMMetadata,
    PaperRecord,
    ResearchPlan,
    SessionStatus,
    StatisticalMethodId,
)
from app.services.llm import StructuredLLMResult


class FakeLLMProvider:
    provider_name = "fake"

    def __init__(self) -> None:
        self._responses = {
            AgentId.RESEARCH_LEAD: ResearchPlan(
                domain="education",
                objectives=["Assess association between study_hours and exam_score."],
                scope="Observational dataset test",
                required_tasks=["literature", "data", "hypothesis", "experiment", "critic", "report"],
                search_keywords=["study hours", "exam score"],
                is_supported=True,
            ),
            AgentId.HYPOTHESIS: HypothesisSpec(
                revision_number=0,
                h0="There is no linear association between study_hours and exam_score.",
                h1="There is a non-zero linear association between study_hours and exam_score.",
                independent_vars=["study_hours"],
                dependent_var="exam_score",
                confounders=[],
                alpha=0.05,
                method_plan=AnalysisPlan(
                    revision_number=0,
                    methods=[StatisticalMethodId.PEARSON_CORRELATION],
                    rationale="Continuous numeric columns.",
                    alpha=0.05,
                    is_exploratory=False,
                ),
                assumptions=["Linearity"],
                is_testable=True,
                supporting_source_ids=["SRC_001"],
                rationale="Observational analysis; does not prove causation.",
            ),
            AgentId.CRITIC: CriticReview(
                revision_number=0,
                decision=CriticDecision.APPROVED,
                strengths=["Valid associational test."],
                limitations=["Observational dataset."],
                issues=[],
            ),
        }

    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type,
        agent_id: AgentId | None = None,
        revision_number: int = 0,
        temperature: float = 0.0,
        max_tokens: int = 1024,
        timeout_s: float = 10.0,
    ) -> StructuredLLMResult:
        meta = LLMMetadata(
            provider="fake",
            model="fake-model",
            agent_id=agent_id,
            revision_number=revision_number,
            latency_ms=1,
            succeeded=True,
        )
        return StructuredLLMResult(
            parsed=self._responses[agent_id],
            metadata=meta,
            attempts=[meta],
        )


class FakeLitClient:
    def search_papers(self, query: str, *, max_results: int = 8, verify_dois: bool = True):
        return [
            PaperRecord(
                title="Study Habits and Exam Outcomes",
                authors=["A. Author"],
                publication_year=2025,
                doi="10.1000/fake-api-test",
                url="https://example.org/study",
                abstract="Study hours correlate with exam scores.",
                provider="openalex",
                is_doi_verified=True,
                is_full_text=False,
            )
        ]


def _make_csv_bytes() -> bytes:
    rows = ["study_hours,exam_score"]
    for i in range(1, 21):
        rows.append(f"{i},{40 + i * 2.5 + (i % 3)}")
    return "\n".join(rows).encode("utf-8")


def _build_client(tmpdir: str) -> TestClient:
    settings = AppSettings(
        database_path=str(Path(tmpdir) / "test.db"),
        storage_root=str(Path(tmpdir) / "storage"),
        max_upload_size_mb=5,
        max_revisions=2,
        cors_origins=("http://localhost:3000",),
        backend_host="127.0.0.1",
        backend_port=8000,
    )
    app = create_app(
        settings=settings,
        llm_provider_factory=lambda: FakeLLMProvider(),
        lit_client=FakeLitClient(),
    )
    return TestClient(app)


def test_health_endpoint_no_secrets() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        with _build_client(tmpdir) as client:
            resp = client.get("/api/v1/health")
            assert resp.status_code == 200
            body = resp.json()
            assert body["status"] == "ok"
            assert body["db_ok"] is True
            assert "providers" in body
            for provider_info in body["providers"].values():
                if "has_api_key" in provider_info:
                    assert isinstance(provider_info["has_api_key"], bool)


def test_dataset_upload_rejects_bad_extension_and_empty() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        with _build_client(tmpdir) as client:
            bad_ext = client.post(
                "/api/v1/datasets/upload",
                files={"file": ("malware.exe", b"mz", "application/octet-stream")},
            )
            assert bad_ext.status_code == 400
            assert bad_ext.json()["error"]["code"] == "INVALID_DATASET"

            empty = client.post(
                "/api/v1/datasets/upload",
                files={"file": ("empty.csv", b"", "text/csv")},
            )
            assert empty.status_code == 400
            assert empty.json()["error"]["code"] == "INVALID_DATASET"


def test_synthetic_dataset_and_preview() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        with _build_client(tmpdir) as client:
            gen = client.post(
                "/api/v1/datasets/generate",
                json={"preset": "education", "row_count": 60, "noise_level": "low", "random_seed": 42},
            )
            assert gen.status_code == 200
            data = gen.json()
            assert data["source_type"] == "SYNTHETIC"
            assert data["is_synthetic"] is True

            preview = client.get(f"/api/v1/datasets/{data['dataset_id']}/preview")
            assert preview.status_code == 200
            assert preview.json()["row_count"] == 60
            assert len(preview.json()["rows"]) == 20


def test_full_session_lifecycle_sse_and_export() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        with _build_client(tmpdir) as client:
            upload = client.post(
                "/api/v1/datasets/upload",
                files={"file": ("study.csv", _make_csv_bytes(), "text/csv")},
            )
            assert upload.status_code == 200
            dataset_id = upload.json()["dataset_id"]

            created = client.post(
                "/api/v1/sessions",
                json={
                    "research_question": "Is study_hours associated with exam_score?",
                    "dataset_id": dataset_id,
                },
            )
            assert created.status_code == 201
            session_id = created.json()["session_id"]

            started = client.post(f"/api/v1/sessions/{session_id}/start")
            assert started.status_code == 202
            assert started.json()["status"] == SessionStatus.RUNNING.value

            # Starting again returns 409 INVALID_STATE_TRANSITION
            dup_start = client.post(f"/api/v1/sessions/{session_id}/start")
            assert dup_start.status_code == 409
            assert dup_start.json()["error"]["code"] == "INVALID_STATE_TRANSITION"

            # Wait for background workflow to finish
            deadline = time.time() + 10.0
            final_status = None
            while time.time() < deadline:
                detail = client.get(f"/api/v1/sessions/{session_id}").json()
                if detail["status"] in ("COMPLETED", "COMPLETED_WITH_LIMITATIONS", "FAILED"):
                    final_status = detail["status"]
                    break
                time.sleep(0.1)

            assert final_status == "COMPLETED"

            # Check outputs, stats, report, and Markdown export
            critic_out = client.get(f"/api/v1/sessions/{session_id}/outputs/critic")
            assert critic_out.status_code == 200
            assert len(critic_out.json()["revisions"]) == 1

            stats = client.get(f"/api/v1/sessions/{session_id}/statistics")
            assert stats.status_code == 200
            assert len(stats.json()["experiments"]) == 1

            report = client.get(f"/api/v1/sessions/{session_id}/report")
            assert report.status_code == 200
            assert "Study Habits and Exam Outcomes" in report.json()["markdown"]

            export = client.get(f"/api/v1/sessions/{session_id}/report/export?format=md")
            assert export.status_code == 200
            assert "text/markdown" in export.headers["content-type"]
            assert "attachment;" in export.headers["content-disposition"]

            # Verify SSE replay returns ordered events and supports Last-Event-ID
            sse_full = client.get(f"/api/v1/sessions/{session_id}/events")
            assert sse_full.status_code == 200
            assert "text/event-stream" in sse_full.headers["content-type"]
            assert "event: research_started" in sse_full.text
            assert "event: research_completed" in sse_full.text

            sse_replay = client.get(
                f"/api/v1/sessions/{session_id}/events",
                headers={"Last-Event-ID": "1"},
            )
            assert sse_replay.status_code == 200
            assert "event: research_started" not in sse_replay.text
            assert "event: research_completed" in sse_replay.text
