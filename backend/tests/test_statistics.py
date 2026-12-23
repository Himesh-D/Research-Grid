"""Numerical & integration unit tests for STAT-01 through STAT-05."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.agents.data import run_data  # noqa: E402
from app.agents.experiment import run_experiment  # noqa: E402
from app.schemas import (  # noqa: E402
    AgentId,
    AgentStatus,
    AnalysisPlan,
    DatasetSourceType,
    HypothesisSpec,
    StatisticalMethodId,
    SyntheticDatasetConfig,
    SyntheticPreset,
    create_initial_state,
)
from app.services.statistics import (  # noqa: E402
    DatasetValidationError,
    execute_statistical_method,
    generate_synthetic_dataset,
    prepare_dataset,
)


class TestDataPrepAndSynthetic(unittest.TestCase):
    def test_synthetic_generator_is_deterministic_and_labeled(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p1 = Path(tmp) / "s1.csv"
            p2 = Path(tmp) / "s2.csv"
            cfg = SyntheticDatasetConfig(preset=SyntheticPreset.EDUCATION, row_count=100, random_seed=7)
            _, st1 = generate_synthetic_dataset(cfg, p1)
            _, st2 = generate_synthetic_dataset(cfg, p2)
            self.assertEqual(st1, DatasetSourceType.SYNTHETIC)
            self.assertEqual(st2, DatasetSourceType.SYNTHETIC)
            self.assertEqual(p1.read_text(encoding="utf-8"), p2.read_text(encoding="utf-8"))

    def test_prepare_dataset_replaces_sentinels_and_preserves_raw(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            raw = Path(tmp) / "raw.csv"
            cleaned = Path(tmp) / "cleaned.csv"
            raw.write_text("a,b\n1,10\n1,10\n-200,20\n3,30\n", encoding="utf-8")
            original_raw = raw.read_text(encoding="utf-8")

            result = prepare_dataset(
                raw,
                cleaned_output_path=cleaned,
                sentinel_values=[-200],
            )

            self.assertEqual(raw.read_text(encoding="utf-8"), original_raw)
            self.assertTrue(cleaned.exists())
            self.assertEqual(result.dataset_profile.row_count, 3)  # duplicate dropped
            self.assertIn("-200", result.dataset_profile.sentinel_codes_detected)
            self.assertEqual(result.dataset_profile.columns[0].missing_count, 1)

    def test_empty_csv_raises_validation_error(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            empty = Path(tmp) / "empty.csv"
            empty.write_text("", encoding="utf-8")
            with self.assertRaises(DatasetValidationError):
                prepare_dataset(empty)


class TestStatisticalRegistryNumerical(unittest.TestCase):
    def test_pearson_spearman_ols_match_scipy_within_1e6(self) -> None:
        rng = np.random.default_rng(123)
        x = rng.normal(10, 2, size=80)
        y = 3.0 + 1.5 * x + rng.normal(0, 1, size=80)
        df = pd.DataFrame({"x": x, "y": y, "x2": rng.normal(0, 1, size=80)})

        p_res, _, _ = execute_statistical_method(
            StatisticalMethodId.PEARSON_CORRELATION, df, {"x": "x", "y": "y", "alpha": 0.05}
        )
        ref_r, ref_p = stats.pearsonr(x, y)
        self.assertAlmostEqual(p_res.statistic_value, ref_r, places=6)
        self.assertAlmostEqual(p_res.p_value, ref_p, places=6)

        s_res, _, _ = execute_statistical_method(
            StatisticalMethodId.SPEARMAN_CORRELATION, df, {"x": "x", "y": "y", "alpha": 0.05}
        )
        ref_rho, ref_sp = stats.spearmanr(x, y)
        self.assertAlmostEqual(s_res.statistic_value, ref_rho, places=6)
        self.assertAlmostEqual(s_res.p_value, ref_sp, places=6)

        o_res, assumptions, reg = execute_statistical_method(
            StatisticalMethodId.OLS_REGRESSION,
            df,
            {"x": ["x", "x2"], "y": "y", "robust_se_hc3": True},
        )
        self.assertIsNotNone(reg)
        self.assertTrue(reg.robust_se_used)  # type: ignore[union-attr]
        self.assertIn("x", reg.vif)  # type: ignore[union-attr]
        self.assertGreater(len(assumptions), 0)
        self.assertAlmostEqual(o_res.effect_size_value, reg.r_squared, places=6)  # type: ignore[union-attr]

    def test_group_tests_t_anova_welch_kruskal(self) -> None:
        rng = np.random.default_rng(42)
        df2 = pd.DataFrame(
            {
                "grp": ["A"] * 25 + ["B"] * 25,
                "val": np.concatenate([rng.normal(0, 1, 25), rng.normal(2, 1, 25)]),
            }
        )
        t_res, _, _ = execute_statistical_method(
            StatisticalMethodId.INDEPENDENT_T_TEST, df2, {"group": "grp", "value": "val"}
        )
        self.assertTrue(t_res.reject_null)
        self.assertIsNotNone(t_res.effect_size_value)

        df3 = pd.DataFrame(
            {
                "grp": ["A"] * 20 + ["B"] * 20 + ["C"] * 20,
                "val": np.concatenate(
                    [rng.normal(0, 1, 20), rng.normal(2, 1.5, 20), rng.normal(4, 2, 20)]
                ),
            }
        )
        for method in (
            StatisticalMethodId.ONE_WAY_ANOVA,
            StatisticalMethodId.WELCH_ANOVA,
            StatisticalMethodId.KRUSKAL_WALLIS,
        ):
            res, _, _ = execute_statistical_method(method, df3, {"group": "grp", "value": "val"})
            self.assertTrue(res.reject_null)
            self.assertIsNotNone(res.effect_size_value)


class TestDataAndExperimentAgents(unittest.TestCase):
    def test_data_then_experiment_end_to_end(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            raw = Path(tmp) / "edu.csv"
            cleaned = Path(tmp) / "edu_clean.csv"
            generate_synthetic_dataset(
                SyntheticDatasetConfig(preset=SyntheticPreset.EDUCATION, row_count=120, random_seed=9),
                raw,
            )
            state = create_initial_state(
                research_question="Is studytime associated with final_grade?",
                dataset_source_type=DatasetSourceType.SYNTHETIC,
                dataset_ref=str(raw),
            )
            state = run_data(state, cleaned_output_path=cleaned)
            self.assertEqual(state.agent_statuses[AgentId.DATA], AgentStatus.COMPLETED)
            self.assertIsNotNone(state.dataset_profile)

            state.hypotheses.append(
                HypothesisSpec(
                    h0="No correlation between studytime and final_grade.",
                    h1="Non-zero correlation between studytime and final_grade.",
                    independent_vars=["studytime"],
                    dependent_var="final_grade",
                    alpha=0.05,
                    method_plan=AnalysisPlan(
                        methods=[
                            StatisticalMethodId.DESCRIPTIVE_STATS,
                            StatisticalMethodId.PEARSON_CORRELATION,
                            StatisticalMethodId.SPEARMAN_CORRELATION,
                        ]
                    ),
                    is_testable=True,
                )
            )
            state = run_experiment(state)
            self.assertEqual(state.agent_statuses[AgentId.EXPERIMENT], AgentStatus.COMPLETED)
            self.assertEqual(len(state.experiment_results), 1)
            self.assertEqual(len(state.experiment_results[0].tests), 3)
            self.assertIn("pandas", state.reproducibility.library_versions)


if __name__ == "__main__":
    unittest.main()
