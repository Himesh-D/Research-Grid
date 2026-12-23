"""Cross-domain validation fixtures & resilience/security tests (TEST-01..04)."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

from app.core import AppSettings
from app.main import create_app
from app.schemas import (
    AgentId,
    AnalysisPlan,
    CriticDecision,
    CriticReview,
    DatasetSourceType,
    HypothesisSpec,
    LLMMetadata,
    ResearchPlan,
    SessionStatus,
    StatisticalMethodId,
    SyntheticDatasetConfig,
    SyntheticPreset,
)
from app.services.literature import LiteratureAPIError
from app.services.llm import (
    FailoverLLMProvider,
    GroqProvider,
    HTTPResponse,
    OllamaProvider,
    StructuredLLMResult,
)
from app.services.statistics import generate_synthetic_dataset, prepare_dataset
from app.services.storage import LocalFileStorage, StorageSecurityError, StorageValidationError


class _ScriptedLLM:
    provider_name = "fake"

    def __init__(self, plan: ResearchPlan, hyp: HypothesisSpec, review: CriticReview) -> None:
        self._map = {
            AgentId.RESEARCH_LEAD: plan,
            AgentId.HYPOTHESIS: hyp,
            AgentId.CRITIC: review,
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
        return StructuredLLMResult(parsed=self._map[agent_id], metadata=meta, attempts=[meta])


class _OutageLitClient:
    def search_papers(self, query: str, *, max_results: int = 8, verify_dois: bool = True):
        raise LiteratureAPIError("Simulated network outage")


def _run_domain_case(tmpdir: str, csv_path: Path, plan: ResearchPlan, hyp: HypothesisSpec) -> dict:
    review = CriticReview(
        revision_number=0,
        decision=CriticDecision.APPROVED,
        strengths=["Pre-registered associational test."],
        limitations=["Observational/synthetic validation fixture; non-causal framing."],
        issues=[],
    )
    settings = AppSettings(
        database_path=str(Path(tmpdir) / "val.db"),
        storage_root=str(Path(tmpdir) / "storage"),
        max_upload_size_mb=5,
        max_revisions=2,
        cors_origins=("http://localhost:3000",),
        backend_host="127.0.0.1",
        backend_port=8000,
    )
    app = create_app(
        settings=settings,
        llm_provider_factory=lambda: _ScriptedLLM(plan, hyp, review),
        lit_client=_OutageLitClient(),
    )
    with TestClient(app) as client:
        up = client.post(
            "/api/v1/datasets/upload",
            files={"file": (csv_path.name, csv_path.read_bytes(), "text/csv")},
        )
        assert up.status_code == 200
        ds_id = up.json()["dataset_id"]

        sess = client.post(
            "/api/v1/sessions",
            json={"research_question": plan.objectives[0], "dataset_id": ds_id},
        )
        assert sess.status_code == 201
        sid = sess.json()["session_id"]

        start = client.post(f"/api/v1/sessions/{sid}/start")
        assert start.status_code == 202

        import time

        deadline = time.time() + 10.0
        detail = {}
        while time.time() < deadline:
            detail = client.get(f"/api/v1/sessions/{sid}").json()
            if detail["status"] in ("COMPLETED", "COMPLETED_WITH_LIMITATIONS", "FAILED"):
                break
            time.sleep(0.1)

        report = client.get(f"/api/v1/sessions/{sid}/report")
        stats = client.get(f"/api/v1/sessions/{sid}/statistics")
        return {
            "status": detail.get("status"),
            "report_status": report.status_code,
            "report_md": report.json().get("markdown", "") if report.status_code == 200 else "",
            "experiments": stats.json().get("experiments", []) if stats.status_code == 200 else [],
        }


def test_case1_education_domain_pipeline() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        csv_path, _ = generate_synthetic_dataset(
            SyntheticDatasetConfig(preset=SyntheticPreset.EDUCATION, row_count=80, random_seed=7),
            output_path=Path(tmpdir) / "education_fixture.csv",
        )
        import pandas as pd

        cols = list(pd.read_csv(csv_path, nrows=1).columns)
        num_cols = [c for c in cols if c != "student_id"][:2]
        plan = ResearchPlan(
            domain="education",
            objectives=[f"Test linear association between {num_cols[0]} and {num_cols[1]}."],
            scope="Synthetic education fixture",
            required_tasks=["literature", "data", "hypothesis", "experiment", "critic", "report"],
            search_keywords=["education", "student performance"],
            is_supported=True,
        )
        hyp = HypothesisSpec(
            revision_number=0,
            h0=f"No linear association exists between {num_cols[0]} and {num_cols[1]}.",
            h1=f"A linear association exists between {num_cols[0]} and {num_cols[1]}.",
            independent_vars=[num_cols[0]],
            dependent_var=num_cols[1],
            alpha=0.05,
            method_plan=AnalysisPlan(
                revision_number=0,
                methods=[StatisticalMethodId.PEARSON_CORRELATION],
                rationale="Two continuous numeric variables.",
                alpha=0.05,
            ),
            assumptions=["Linearity"],
            is_testable=True,
            rationale="Associational analysis; does not prove causation.",
        )
        result = _run_domain_case(tmpdir, csv_path, plan, hyp)
        assert result["status"] == SessionStatus.COMPLETED.value
        assert result["report_status"] == 200
        assert len(result["experiments"]) == 1


def test_case2_environment_sentinel_code_handling() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        raw_csv = Path(tmpdir) / "air_quality_fixture.csv"
        lines = ["co_gt,temp_c,rh"]
        for i in range(1, 26):
            co_val = "-200" if i % 6 == 0 else f"{1.2 + i * 0.1:.2f}"
            lines.append(f"{co_val},{18 + i * 0.4:.2f},{55 - (i % 8)}")
        raw_csv.write_text("\n".join(lines), encoding="utf-8")

        prepared = prepare_dataset(
            raw_csv,
            cleaned_output_path=Path(tmpdir) / "cleaned_air.csv",
            source_type=DatasetSourceType.UPLOADED_CSV,
        )
        assert prepared.dataset_profile.row_count == 25
        assert any("sentinel" in step.step_name.lower() or "sentinel" in step.description.lower()
                   for step in prepared.preprocessing_history)
        assert raw_csv.read_text(encoding="utf-8").count("-200") > 0  # raw file untouched


def test_case3_food_science_group_comparison_pipeline() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        csv_path = Path(tmpdir) / "wine_fixture.csv"
        lines = ["quality_group,alcohol"]
        for g_idx, group in enumerate(("low", "mid", "high")):
            for j in range(15):
                lines.append(f"{group},{9.2 + g_idx * 1.1 + (j % 5) * 0.12:.2f}")
        csv_path.write_text("\n".join(lines), encoding="utf-8")

        plan = ResearchPlan(
            domain="food_science",
            objectives=["Compare alcohol concentration across quality_group tiers."],
            scope="Food science group comparison fixture",
            required_tasks=["literature", "data", "hypothesis", "experiment", "critic", "report"],
            search_keywords=["wine quality", "alcohol"],
            is_supported=True,
        )
        hyp = HypothesisSpec(
            revision_number=0,
            h0="Mean alcohol concentration does not differ across quality_group tiers.",
            h1="Mean alcohol concentration differs across at least two quality_group tiers.",
            independent_vars=["quality_group"],
            dependent_var="alcohol",
            alpha=0.05,
            method_plan=AnalysisPlan(
                revision_number=0,
                methods=[
                    StatisticalMethodId.ONE_WAY_ANOVA,
                    StatisticalMethodId.KRUSKAL_WALLIS,
                ],
                rationale="Multi-group comparison across 3 ordered tiers.",
                alpha=0.05,
            ),
            assumptions=["Independence", "Normality", "Homoscedasticity"],
            is_testable=True,
            rationale="Observational comparison; does not prove causation.",
        )
        result = _run_domain_case(tmpdir, csv_path, plan, hyp)
        assert result["status"] == SessionStatus.COMPLETED.value
        assert len(result["experiments"]) == 1
        assert len(result["experiments"][0]["tests"]) == 2


def test_case4_resilience_security_and_failover() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        # Path traversal & disallowed extension blocked
        storage = LocalFileStorage(tmpdir, max_upload_size_mb=1)
        for bad_name in ("../../etc/passwd.csv", "payload.exe"):
            try:
                storage.save_bytes(
                    session_id="sec-test",
                    subdir="raw",
                    filename=bad_name,
                    data=b"a,b\n1,2\n",
                )
                raise AssertionError(f"Expected rejection for {bad_name}")
            except (StorageSecurityError, StorageValidationError):
                pass

        # Groq 429/503 falls back cleanly to local Ollama
        plan_json = json.dumps(
            {
                "domain": "general",
                "objectives": ["Verify fallback"],
                "scope": "Test",
                "required_tasks": ["data"],
                "search_keywords": [],
                "is_supported": True,
                "unsupported_reason": None,
                "warnings": [],
            }
        )
        groq = GroqProvider(
            api_key="k",
            model="m-groq",
            max_retries=0,
            http_post=lambda u, h, p, t: HTTPResponse(status_code=429, body="quota"),
        )
        ollama = OllamaProvider(
            model="m-ollama",
            max_retries=0,
            http_post=lambda u, h, p, t: HTTPResponse(
                status_code=200,
                body=json.dumps(
                    {
                        "message": {"content": plan_json},
                        "prompt_eval_count": 5,
                        "eval_count": 10,
                    }
                ),
            ),
        )
        res = FailoverLLMProvider([groq, ollama]).generate_structured(
            system_prompt="sys",
            user_prompt="usr",
            schema=ResearchPlan,
        )
        assert res.metadata.provider == "ollama"
        assert len(res.attempts) == 2

        # 404 canonical error envelope
        settings = AppSettings(
            database_path=str(Path(tmpdir) / "err.db"),
            storage_root=str(Path(tmpdir) / "store"),
            max_upload_size_mb=1,
            max_revisions=2,
            cors_origins=("http://localhost:3000",),
            backend_host="127.0.0.1",
            backend_port=8000,
        )
        with TestClient(create_app(settings=settings)) as client:
            r404 = client.get("/api/v1/sessions/does-not-exist")
            assert r404.status_code == 404
            assert r404.json()["error"]["code"] == "NOT_FOUND"
