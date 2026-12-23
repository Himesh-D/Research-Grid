"""Unit tests for Google Gemini adapter and centralized multi-provider router."""

from __future__ import annotations

import json
import pytest
from pydantic import BaseModel

from app.services.llm import (
    FailoverLLMProvider,
    GeminiProvider,
    LLMAllProvidersFailedError,
    LLMConfig,
    LLMConfigurationError,
    LLMRateLimitError,
    LLMSchemaValidationError,
    LLMTransientError,
    SUPPORTED_PROVIDERS,
    create_llm_client,
    get_configured_providers_summary,
    reset_provider_telemetry,
)


class _SampleOut(BaseModel):
    answer: str
    score: float


def setup_function() -> None:
    reset_provider_telemetry()


def test_supported_providers_exclusively_gemini_groq_ollama() -> None:
    assert SUPPORTED_PROVIDERS == ("gemini", "groq", "ollama")


def test_config_production_disables_ollama_by_default() -> None:
    cfg = LLMConfig.from_env(
        {
            "APP_ENV": "production",
            "GEMINI_API_KEY": "test-gem-key",
            "GEMINI_MODEL": "gemini-2.5-flash",
            "GROQ_API_KEY": "test-groq-key",
            "GROQ_MODEL": "llama-3.3-70b-versatile",
        }
    )
    assert cfg.primary_provider == "gemini"
    assert cfg.failover_order == ("gemini", "groq")
    assert cfg.ollama_enabled is False


def test_config_development_defaults_gemini_groq_ollama() -> None:
    cfg = LLMConfig.from_env({"APP_ENV": "development"})
    assert cfg.primary_provider == "gemini"
    assert cfg.failover_order == ("gemini", "groq", "ollama")
    assert cfg.ollama_enabled is True


def test_config_strips_quotes_and_supports_legacy_keys() -> None:
    cfg = LLMConfig.from_env(
        {
            "LLM_PROVIDER": '"groq"',
            "LLM_FAILOVER_ORDER": "'groq,ollama'",
            "LLM_TIMEOUT_SECONDS": "45",
        }
    )
    assert cfg.primary_provider == "groq"
    assert cfg.failover_order == ("groq", "ollama")
    assert cfg.timeout_s == 45.0


def test_gemini_structured_output_and_token_extraction() -> None:
    def fake_gen(sys_p: str, usr_p: str, temp: float, max_tok: int, timeout: float):
        return (json.dumps({"answer": "ok", "score": 0.91}), 120, 45, 165)

    provider = GeminiProvider(
        api_key="dummy-key",
        model="gemini-2.5-flash",
        generate_fn=fake_gen,
        sleep_fn=lambda _: None,
    )
    res = provider.generate_structured(
        system_prompt="You are a test.",
        user_prompt="Return ok.",
        schema=_SampleOut,
    )
    assert res.parsed.answer == "ok"
    assert res.parsed.score == pytest.approx(0.91)
    assert res.metadata.provider == "gemini"
    assert res.metadata.prompt_tokens == 120
    assert res.metadata.completion_tokens == 45
    assert res.metadata.total_tokens == 165


def test_gemini_missing_credentials_raises_config_error() -> None:
    with pytest.raises(LLMConfigurationError):
        GeminiProvider(api_key="", model="gemini-2.5-flash")
    with pytest.raises(LLMConfigurationError):
        GeminiProvider(api_key="dummy-key", model="")


def test_gemini_invalid_json_retries_then_raises_schema_error() -> None:
    calls = {"n": 0}

    def bad_gen(*args):
        calls["n"] += 1
        return ("not valid json", 10, 5, 15)

    provider = GeminiProvider(
        api_key="dummy-key",
        model="gemini-2.5-flash",
        max_retries=1,
        generate_fn=bad_gen,
        sleep_fn=lambda _: None,
    )
    with pytest.raises(LLMSchemaValidationError):
        provider.generate_structured(
            system_prompt="sys", user_prompt="usr", schema=_SampleOut
        )
    assert calls["n"] == 2


def test_failover_gemini_rate_limit_to_groq_and_cooldown() -> None:
    gem_calls = {"n": 0}
    groq_calls = {"n": 0}

    def gem_rate_limited(*args):
        gem_calls["n"] += 1
        raise LLMRateLimitError("gemini rate limited (HTTP 429): quota exceeded")

    class _FakeGroq:
        provider_name = "groq"
        model = "test-groq"

        def generate_structured(self, **kwargs):
            groq_calls["n"] += 1
            from app.schemas.envelopes import LLMMetadata
            from app.services.llm import StructuredLLMResult

            meta = LLMMetadata(
                provider="groq", model=self.model, latency_ms=12, total_tokens=50, succeeded=True
            )
            return StructuredLLMResult(
                parsed=_SampleOut(answer="from_groq", score=0.5),
                metadata=meta,
                attempts=[meta],
            )

    gemini = GeminiProvider(
        api_key="dummy",
        model="gemini-2.5-flash",
        max_retries=0,
        generate_fn=gem_rate_limited,
        sleep_fn=lambda _: None,
    )
    router = FailoverLLMProvider([gemini, _FakeGroq()], rate_limit_cooldown_s=60.0)

    # First call: Gemini fails 429 -> falls back to Groq & puts Gemini in cooldown
    r1 = router.generate_structured(system_prompt="s", user_prompt="u", schema=_SampleOut)
    assert r1.parsed.answer == "from_groq"
    assert len(r1.attempts) == 2
    assert r1.attempts[0].provider == "gemini" and not r1.attempts[0].succeeded
    assert r1.attempts[1].provider == "groq" and r1.attempts[1].succeeded
    assert gem_calls["n"] == 1
    assert groq_calls["n"] == 1

    # Second call: Gemini is cooling down -> skips directly to Groq!
    r2 = router.generate_structured(system_prompt="s", user_prompt="u", schema=_SampleOut)
    assert r2.parsed.answer == "from_groq"
    assert gem_calls["n"] == 1
    assert groq_calls["n"] == 2

    # Secret-free summary reflects cooldown and real token count
    cfg = LLMConfig.from_env(
        {
            "GEMINI_API_KEY": "secret-should-not-leak",
            "GEMINI_MODEL": "gemini-2.5-flash",
            "GROQ_API_KEY": "secret-groq",
            "GROQ_MODEL": "test-groq",
        }
    )
    summary = get_configured_providers_summary(cfg)
    assert set(summary.keys()) == {"gemini", "groq", "ollama"}
    assert summary["gemini"]["state"] == "cooling_down"
    assert summary["gemini"]["cooldown_remaining_s"] > 0
    assert summary["groq"]["state"] == "available"
    assert summary["groq"]["total_tokens"] == 100
    assert "secret-should-not-leak" not in json.dumps(summary)
    assert "secret-groq" not in json.dumps(summary)


def test_all_providers_failed_preserves_attempts() -> None:
    def fail_gem(*args):
        raise LLMTransientError("gemini 503 unavailable")

    gemini = GeminiProvider(
        api_key="dummy",
        model="gemini-2.5-flash",
        max_retries=0,
        generate_fn=fail_gem,
        sleep_fn=lambda _: None,
    )
    router = FailoverLLMProvider([gemini])
    with pytest.raises(LLMAllProvidersFailedError) as exc_info:
        router.generate_structured(system_prompt="s", user_prompt="u", schema=_SampleOut)
    assert len(exc_info.value.attempts) == 1
    assert exc_info.value.attempts[0].provider == "gemini"
    assert not exc_info.value.attempts[0].succeeded


def test_create_llm_client_excludes_disabled_ollama_in_prod() -> None:
    cfg = LLMConfig.from_env(
        {
            "APP_ENV": "production",
            "GEMINI_API_KEY": "k1",
            "GEMINI_MODEL": "gemini-3.5-flash-lite",
            "GROQ_API_KEY": "k2",
            "GROQ_MODEL": "llama-3.3-70b-versatile",
        }
    )
    router = create_llm_client(config=cfg)
    assert isinstance(router, FailoverLLMProvider)
    assert [p.provider_name for p in router.providers] == ["gemini", "groq"]


def test_gemini_ttl_cache_avoids_duplicate_api_calls() -> None:
    from app.services.llm.base import BoundedTTLCache

    calls = {"n": 0}
    cache = BoundedTTLCache(max_entries=16, ttl_s=60.0)

    def gen(*args):
        calls["n"] += 1
        return (json.dumps({"answer": "cached", "score": 0.88}), 100, 20, 120)

    provider = GeminiProvider(
        api_key="dummy",
        model="gemini-3.5-flash-lite",
        cache=cache,
        generate_fn=gen,
        sleep_fn=lambda _: None,
    )
    r1 = provider.generate_structured(system_prompt="s", user_prompt="u", schema=_SampleOut)
    r2 = provider.generate_structured(system_prompt="s", user_prompt="u", schema=_SampleOut)
    assert calls["n"] == 1
    assert r1.parsed == r2.parsed
    assert r2.metadata.total_tokens == 0
    assert r2.metadata.latency_ms == 0


def test_gemini_rate_limiter_enforces_rpm_window() -> None:
    from app.services.llm.base import SlidingWindowRateLimiter

    sleeps: list[float] = []
    limiter = SlidingWindowRateLimiter(rpm_limit=2, window_s=60.0)
    assert limiter.acquire(sleep_fn=sleeps.append) == 0.0
    assert limiter.acquire(sleep_fn=sleeps.append) == 0.0
    assert len(sleeps) == 0
    # Verify non-empty model rotation list is accepted
    provider = GeminiProvider(
        api_key="dummy",
        model="gemini-3.5-flash-lite",
        fallback_models=("gemini-3.1-flash-lite", "gemini-3.5-flash"),
        rpm_limit=10,
    )
    assert provider._models == ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash")
