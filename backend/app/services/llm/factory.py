"""Factory, ordered failover wrapper, and safe health summary (ORCH-02)."""

from __future__ import annotations

import time
from typing import Any

from app.schemas.base import utc_now_iso
from app.schemas.enums import AgentId
from app.schemas.envelopes import LLMMetadata

from .base import (
    HTTPPostFn,
    LLMAllProvidersFailedError,
    LLMConfig,
    LLMConfigurationError,
    LLMError,
    LLMProvider,
    SleepFn,
    StructuredLLMResult,
    T,
)
from .providers import AnthropicProvider, GroqProvider, OllamaProvider, OpenAIProvider

SUPPORTED_PROVIDERS = ("groq", "openai", "anthropic", "ollama")


class FailoverLLMProvider:
    """Calls an ordered list of LLMProviders and records every attempt truthfully."""

    def __init__(self, providers: list[LLMProvider]) -> None:
        if not providers:
            raise LLMConfigurationError(
                "At least one configured LLM provider is required for FailoverLLMProvider."
            )
        self._providers = providers
        self.provider_name = providers[0].provider_name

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

        for provider in self._providers:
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
                result.attempts = [*attempts, result.metadata]
                return result
            except LLMError as exc:
                latency_ms = max(0, int((time.monotonic() - started) * 1000))
                model_id = getattr(provider, "model", "unknown")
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
        "http_post": http_post,
        "sleep_fn": sleep_fn,
        "backoff_base_s": backoff_base_s,
    }

    if name == "groq":
        return GroqProvider(api_key=cfg.groq_api_key, model=cfg.groq_model, **common)
    if name == "openai":
        return OpenAIProvider(api_key=cfg.openai_api_key, model=cfg.openai_model, **common)
    if name == "anthropic":
        return AnthropicProvider(
            api_key=cfg.anthropic_api_key, model=cfg.anthropic_model, **common
        )
    if name == "ollama":
        return OllamaProvider(
            base_url=cfg.ollama_base_url, model=cfg.ollama_model, **common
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
    """Build the configured primary LLMProvider or FailoverLLMProvider chain."""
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
    for name in cfg.failover_order:
        try:
            ordered.append(
                create_provider(
                    name,
                    config=cfg,
                    http_post=http_post,
                    sleep_fn=sleep_fn,
                    backoff_base_s=backoff_base_s,
                )
            )
        except LLMConfigurationError as exc:
            skipped_errors.append(f"{name}: {exc}")

    if not ordered:
        raise LLMConfigurationError(
            "No LLM providers are configured properly. " + " | ".join(skipped_errors)
        )
    if len(ordered) == 1:
        return ordered[0]
    return FailoverLLMProvider(ordered)


def get_configured_providers_summary(config: LLMConfig | None = None) -> dict[str, dict[str, Any]]:
    """Return a secret-free configuration summary suitable for /api/v1/health."""
    cfg = config or LLMConfig.from_env()
    return {
        "groq": {
            "configured": bool(cfg.groq_api_key and cfg.groq_model),
            "has_api_key": bool(cfg.groq_api_key),
            "model_configured": bool(cfg.groq_model),
        },
        "openai": {
            "configured": bool(cfg.openai_api_key and cfg.openai_model),
            "has_api_key": bool(cfg.openai_api_key),
            "model_configured": bool(cfg.openai_model),
        },
        "anthropic": {
            "configured": bool(cfg.anthropic_api_key and cfg.anthropic_model),
            "has_api_key": bool(cfg.anthropic_api_key),
            "model_configured": bool(cfg.anthropic_model),
        },
        "ollama": {
            "configured": bool(cfg.ollama_model),
            "base_url": cfg.ollama_base_url,
            "model_configured": bool(cfg.ollama_model),
        },
    }
