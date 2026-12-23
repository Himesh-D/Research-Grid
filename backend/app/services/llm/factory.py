"""Centralized LLM provider router, cooldown/quota tracker, and factory (ORCH-02)."""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from typing import Any

from app.schemas.base import utc_now_iso
from app.schemas.enums import AgentId
from app.schemas.envelopes import LLMMetadata

from .base import (
    BoundedTTLCache,
    HTTPPostFn,
    LLMAllProvidersFailedError,
    LLMConfig,
    LLMConfigurationError,
    LLMError,
    LLMProvider,
    LLMRateLimitError,
    LLMTransientError,
    SleepFn,
    StructuredLLMResult,
    T,
)
from .providers import GeminiProvider, GroqProvider, OllamaProvider

SUPPORTED_PROVIDERS = ("gemini", "groq", "ollama")
_SHARED_CACHE = BoundedTTLCache(max_entries=128, ttl_s=600.0)


@dataclass
class _ProviderTelemetry:
    """In-memory per-provider quota & cooldown state (single-backend lightweight tracker)."""

    requests_succeeded: int = 0
    requests_failed: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    last_success_at: str | None = None
    last_error_at: str | None = None
    last_error: str | None = None
    cooldown_until: float = 0.0

    def is_cooling_down(self) -> bool:
        return time.monotonic() < self.cooldown_until

    def remaining_cooldown_s(self) -> int:
        return max(0, int(self.cooldown_until - time.monotonic()))


_TELEMETRY_LOCK = threading.Lock()
_TELEMETRY: dict[str, _ProviderTelemetry] = {
    name: _ProviderTelemetry() for name in SUPPORTED_PROVIDERS
}


def reset_provider_telemetry() -> None:
    """Reset in-memory telemetry (used by unit tests)."""
    with _TELEMETRY_LOCK:
        for name in SUPPORTED_PROVIDERS:
            _TELEMETRY[name] = _ProviderTelemetry()


def _record_success(provider_name: str, meta: LLMMetadata) -> None:
    with _TELEMETRY_LOCK:
        t = _TELEMETRY.setdefault(provider_name, _ProviderTelemetry())
        t.requests_succeeded += 1
        t.last_success_at = utc_now_iso()
        if isinstance(meta.prompt_tokens, int):
            t.prompt_tokens += meta.prompt_tokens
        if isinstance(meta.completion_tokens, int):
            t.completion_tokens += meta.completion_tokens
        if isinstance(meta.total_tokens, int):
            t.total_tokens += meta.total_tokens


def _record_failure(provider_name: str, err: LLMError, cooldown_s: float = 0.0) -> None:
    with _TELEMETRY_LOCK:
        t = _TELEMETRY.setdefault(provider_name, _ProviderTelemetry())
        t.requests_failed += 1
        t.last_error_at = utc_now_iso()
        t.last_error = str(err)[:220]
        if cooldown_s > 0:
            t.cooldown_until = max(t.cooldown_until, time.monotonic() + cooldown_s)


class FailoverLLMProvider:
    """Centralized router calling eligible providers in priority order with cooldowns & concurrency limits."""

    def __init__(
        self,
        providers: list[LLMProvider],
        *,
        max_concurrent_requests: int = 2,
        rate_limit_cooldown_s: float = 30.0,
        transient_cooldown_s: float = 10.0,
    ) -> None:
        if not providers:
            raise LLMConfigurationError(
                "At least one configured LLM provider is required for FailoverLLMProvider."
            )
        self._providers = providers
        self.provider_name = providers[0].provider_name
        self._semaphore = threading.Semaphore(max(1, max_concurrent_requests))
        self._rate_limit_cooldown_s = rate_limit_cooldown_s
        self._transient_cooldown_s = transient_cooldown_s

    @property
    def providers(self) -> tuple[LLMProvider, ...]:
        return tuple(self._providers)

    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[T],
        temperature: float | None = None,
        max_tokens: int | None = None,
        timeout_s: float | None = None,
        agent_id: AgentId | None = None,
        revision_number: int = 0,
    ) -> StructuredLLMResult[T]:
        attempts: list[LLMMetadata] = []
        errors: list[str] = []

        # Partition into non-cooling providers first, then cooling providers as last resort
        with _TELEMETRY_LOCK:
            eligible = [
                p for p in self._providers if not _TELEMETRY.get(p.provider_name, _ProviderTelemetry()).is_cooling_down()
            ]
            cooling = [
                p for p in self._providers if p not in eligible
            ]
        ordered = eligible if eligible else cooling

        with self._semaphore:
            for provider in ordered:
                started = time.monotonic()
                try:
                    result = provider.generate_structured(
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                        schema=schema,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        timeout_s=timeout_s,
                        agent_id=agent_id,
                        revision_number=revision_number,
                    )
                    _record_success(provider.provider_name, result.metadata)
                    result.attempts = [*attempts, result.metadata]
                    return result
                except LLMError as exc:
                    latency_ms = max(0, int((time.monotonic() - started) * 1000))
                    model_id = getattr(provider, "model", "unknown")
                    cd = 0.0
                    if isinstance(exc, LLMRateLimitError):
                        cd = self._rate_limit_cooldown_s
                    elif isinstance(exc, LLMTransientError):
                        cd = self._transient_cooldown_s
                    _record_failure(provider.provider_name, exc, cooldown_s=cd)
                    attempts.append(
                        LLMMetadata(
                            agent_id=agent_id,
                            provider=provider.provider_name,
                            model=model_id,
                            latency_ms=latency_ms,
                            revision_number=revision_number,
                            succeeded=False,
                            error_message=str(exc),
                            timestamp=utc_now_iso(),
                        )
                    )
                    errors.append(f"{provider.provider_name}: {exc}")

        raise LLMAllProvidersFailedError(
            "All configured LLM providers failed: " + " | ".join(errors),
            attempts=attempts,
        )


def create_provider(
    provider_name: str,
    *,
    config: LLMConfig | None = None,
    http_post: HTTPPostFn | None = None,
    sleep_fn: SleepFn | None = None,
    backoff_base_s: float = 0.5,
) -> LLMProvider:
    """Instantiate a single LLMProvider adapter from LLMConfig."""
    cfg = config or LLMConfig.from_env()
    name = provider_name.strip().lower()

    common: dict[str, Any] = {
        "max_retries": cfg.max_retries,
        "default_temperature": cfg.temperature,
        "default_max_tokens": cfg.max_tokens,
        "default_timeout_s": cfg.timeout_s,
        "sleep_fn": sleep_fn if sleep_fn is not None else time.sleep,
        "backoff_base_s": backoff_base_s,
    }

    if name == "gemini":
        if not cfg.gemini_enabled:
            raise LLMConfigurationError("Gemini provider is disabled (GEMINI_ENABLED=false).")
        return GeminiProvider(
            api_key=cfg.gemini_api_key,
            model=cfg.gemini_model,
            fallback_models=cfg.gemini_fallback_models,
            rpm_limit=cfg.gemini_rpm_limit,
            cache=_SHARED_CACHE if cfg.cache_enabled else None,
            max_retry_delay_s=cfg.max_retry_delay_s,
            **common,
        )
    if name == "groq":
        if not cfg.groq_enabled:
            raise LLMConfigurationError("Groq provider is disabled (GROQ_ENABLED=false).")
        return GroqProvider(
            api_key=cfg.groq_api_key,
            model=cfg.groq_model,
            http_post=http_post,
            **common,
        )
    if name == "ollama":
        if not cfg.ollama_enabled:
            raise LLMConfigurationError(
                "Ollama provider is disabled (OLLAMA_ENABLED=false or production mode)."
            )
        return OllamaProvider(
            base_url=cfg.ollama_base_url,
            model=cfg.ollama_model,
            http_post=http_post,
            **common,
        )

    raise LLMConfigurationError(
        f"Unsupported LLM provider {provider_name!r}. Supported: {', '.join(SUPPORTED_PROVIDERS)}."
    )


def create_llm_client(
    *,
    config: LLMConfig | None = None,
    use_failover: bool = True,
    http_post: HTTPPostFn | None = None,
    sleep_fn: SleepFn | None = None,
    backoff_base_s: float = 0.5,
) -> LLMProvider:
    """Build the configured primary LLMProvider or centralized FailoverLLMProvider router."""
    cfg = config or LLMConfig.from_env()
    if not use_failover:
        return create_provider(
            cfg.primary_provider,
            config=cfg,
            http_post=http_post,
            sleep_fn=sleep_fn,
            backoff_base_s=backoff_base_s,
        )

    ordered: list[LLMProvider] = []
    skipped_errors: list[str] = []
    seen: set[str] = set()
    for name in cfg.failover_order:
        key = name.strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        try:
            ordered.append(
                create_provider(
                    key,
                    config=cfg,
                    http_post=http_post,
                    sleep_fn=sleep_fn,
                    backoff_base_s=backoff_base_s,
                )
            )
        except LLMConfigurationError as exc:
            skipped_errors.append(f"{key}: {exc}")

    if not ordered:
        raise LLMConfigurationError(
            "No LLM providers are configured properly. " + " | ".join(skipped_errors)
        )
    return FailoverLLMProvider(
        ordered,
        max_concurrent_requests=cfg.max_concurrent_requests,
    )


def get_configured_providers_summary(config: LLMConfig | None = None) -> dict[str, dict[str, Any]]:
    """Return a secret-free configuration & telemetry summary suitable for /api/v1/health."""
    cfg = config or LLMConfig.from_env()
    with _TELEMETRY_LOCK:
        def _snap(name: str, enabled: bool, has_key: bool, model: str | None, extra: dict[str, Any] | None = None) -> dict[str, Any]:
            t = _TELEMETRY.get(name, _ProviderTelemetry())
            configured = enabled and bool(model) and (has_key if name != "ollama" else True)
            if not enabled:
                state = "disabled"
            elif not configured:
                state = "not_configured"
            elif t.is_cooling_down():
                state = "cooling_down"
            elif t.last_success_at:
                state = "available"
            else:
                state = "configured_untested"
            out: dict[str, Any] = {
                "enabled": enabled,
                "configured": configured,
                "has_api_key": has_key,
                "model_configured": bool(model),
                "model": model if model else None,
                "state": state,
                "priority_index": (
                    cfg.failover_order.index(name) if name in cfg.failover_order else None
                ),
                "cooldown_remaining_s": t.remaining_cooldown_s(),
                "requests_succeeded": t.requests_succeeded,
                "requests_failed": t.requests_failed,
                "total_tokens": t.total_tokens if t.total_tokens > 0 else None,
                "last_success_at": t.last_success_at,
            }
            if extra:
                out.update(extra)
            return out

        return {
            "gemini": _snap("gemini", cfg.gemini_enabled, bool(cfg.gemini_api_key), cfg.gemini_model),
            "groq": _snap("groq", cfg.groq_enabled, bool(cfg.groq_api_key), cfg.groq_model),
            "ollama": _snap(
                "ollama",
                cfg.ollama_enabled,
                True,
                cfg.ollama_model,
                {
                    "base_url": cfg.ollama_base_url,
                    "cloud_restricted": cfg.app_env in ("production", "prod"),
                },
            ),
        }
