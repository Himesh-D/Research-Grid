"""Deterministic, clearly labeled synthetic dataset generator (STAT-02).

Always marks generated datasets as `DatasetSourceType.SYNTHETIC` so they are
never presented as real-world empirical evidence (rules.md Section 1).
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from app.schemas import (
    DatasetSourceType,
    NoiseLevel,
    SyntheticDatasetConfig,
    SyntheticPreset,
)

_NOISE_SCALE = {
    NoiseLevel.LOW: 0.5,
    NoiseLevel.MEDIUM: 1.5,
    NoiseLevel.HIGH: 3.0,
}


def generate_synthetic_dataset(
    config: SyntheticDatasetConfig,
    output_path: str | Path,
) -> tuple[Path, DatasetSourceType]:
    """Generate a deterministic CSV dataset from SyntheticDatasetConfig.

    Returns `(output_path, DatasetSourceType.SYNTHETIC)`.
    """
    rng = np.random.default_rng(config.random_seed)
    n = config.row_count
    noise = _NOISE_SCALE[config.noise_level]

    if config.preset == SyntheticPreset.EDUCATION:
        studytime = rng.integers(1, 5, size=n)
        absences = rng.integers(0, 20, size=n)
        prior_score = np.clip(rng.normal(11.0, 2.5, size=n), 0, 20)
        final_grade = np.clip(
            prior_score + 1.1 * studytime - 0.12 * absences + rng.normal(0, noise, size=n),
            0,
            20,
        )
        df = pd.DataFrame(
            {
                "studytime": studytime,
                "absences": absences,
                "prior_score": np.round(prior_score, 2),
                "final_grade": np.round(final_grade, 2),
            }
        )
    elif config.preset == SyntheticPreset.ENVIRONMENT:
        temperature = rng.normal(22.0, 6.0, size=n)
        humidity = np.clip(rng.normal(55.0, 15.0, size=n), 10, 100)
        traffic_index = np.clip(rng.normal(50.0, 18.0, size=n), 5, 100)
        no2_level = np.clip(
            18.0 + 0.65 * traffic_index - 0.18 * humidity + rng.normal(0, noise * 3.0, size=n),
            1,
            250,
        )
        df = pd.DataFrame(
            {
                "temperature": np.round(temperature, 2),
                "humidity": np.round(humidity, 2),
                "traffic_index": np.round(traffic_index, 2),
                "no2_level": np.round(no2_level, 2),
            }
        )
    elif config.preset == SyntheticPreset.FOOD_SCIENCE:
        group = rng.choice(["low", "medium", "high"], size=n, p=[0.3, 0.4, 0.3])
        base_map = {"low": 5.0, "medium": 6.0, "high": 7.0}
        base_quality = np.array([base_map[g] for g in group], dtype=float)
        acidity = np.clip(rng.normal(7.2, 1.1, size=n), 4.0, 12.0)
        alcohol = np.clip(rng.normal(10.5, 1.2, size=n), 8.0, 15.0)
        quality_score = np.clip(
            base_quality + 0.25 * (alcohol - 10.5) + rng.normal(0, noise * 0.4, size=n),
            1,
            10,
        )
        df = pd.DataFrame(
            {
                "quality_tier": group,
                "acidity": np.round(acidity, 3),
                "alcohol": np.round(alcohol, 2),
                "quality_score": np.round(quality_score, 2),
            }
        )
    else:
        x1 = rng.normal(0.0, 1.0, size=n)
        x2 = rng.normal(5.0, 2.0, size=n)
        group = rng.choice(["A", "B", "C"], size=n)
        y = 2.0 + 1.5 * x1 - 0.3 * x2 + rng.normal(0, noise, size=n)
        df = pd.DataFrame(
            {
                "x1": np.round(x1, 4),
                "x2": np.round(x2, 4),
                "group": group,
                "y": np.round(y, 4),
            }
        )

    out_path = Path(output_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(out_path, index=False)
    return out_path, DatasetSourceType.SYNTHETIC
