"""Provider adapters for Google Gemini (google-genai), Groq, and local Ollama (ORCH-02)."""

from __future__ import annotations

import time
from typing import Any, Callable

from pydantic import BaseModel, ValidationError

from app.schemas.base import utc_now_iso
from app.schemas.enums import AgentId
from app.schemas.envelopes import LLMMetadata

from .base import (
    BaseHTTPJSONProvider,
    BoundedTTLCache,
    HTTPPostFn,
    LLMConfigurationError,
    LLMError,
    LLMRateLimitError,
    LLMSchemaValidationError,
    LLMTransientError,
    SleepFn,
    SlidingWindowRateLimiter,
    StructuredLLMResult,
    T,
    _extract_retry_delay_s,
    build_schema_instruction,
    extract_json_object,
)


def _extract_openai_compatible(
    response_json: dict[str, Any],
) -> tuple[str, int | None, int | None, int | None]:
    choices = response_json.get("choices") or []
    message = choices[0].get("message", {}) if choices else {}
    content = message.get("content") or ""
    usage = response_json.get("usage") or {}
    return (
        content,
        usage.get("prompt_tokens"),
        usage.get("completion_tokens"),
        usage.get("total_tokens"),
    )


def _classify_gemini_exception(exc: Exception, model: str) -> LLMError:
    """Map Google Gen AI SDK exceptions into canonical ResearchGrid LLM errors."""
    msg = str(exc)
    lower = msg.lower()
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)

    if code == 429 or "resource_exhausted" in lower or "quota" in lower or "rate limit" in lower:
        return LLMRateLimitError(f"gemini rate limited (HTTP 429): {msg[:300]}")
    if code in (401, 403) or "api key" in lower or "permission_denied" in lower or "unauthenticated" in lower:
        return LLMConfigurationError(f"gemini authentication/access failed: {msg[:250]}")
    if code == 404 or ("model" in lower and ("not found" in lower or "unsupported" in lower)):
        return LLMConfigurationError(f"gemini model '{model}' not found or unsupported: {msg[:250]}")
    if (
        (isinstance(code, int) and code >= 500)
        or "timeout" in lower
        or "deadline" in lower
        or "connection" in lower
        or "unavailable" in lower
    ):
        return LLMTransientError(f"gemini transient/network error: {msg[:300]}")
    return LLMError(f"gemini request failed: {msg[:300]}")


GeminiGenerateFn = Callable[[str, str, float, int, float], tuple[str, int | None, int | None, int | None]]


class GeminiProvider:
    """Google Gemini adapter powered by the official `google-genai` Python SDK."""

    provider_name = "gemini"

    def __init__(
        self,
        *,
        api_key: str | None,
        model: str | None,
        fallback_models: tuple[str, ...] = (),
        rpm_limit: int = 10,
        cache: BoundedTTLCache | None = None,
        max_retries: int = 2,
        default_temperature: float = 0.2,
        default_max_tokens: int = 2048,
        default_timeout_s: float = 60.0,
        sleep_fn: SleepFn = time.sleep,
        backoff_base_s: float = 0.5,
        max_retry_delay_s: float = 20.0,
        generate_fn: GeminiGenerateFn | None = None,
        client: Any | None = None,
    ) -> None:
        if not api_key or not api_key.strip():
            raise LLMConfigurationError("GEMINI_API_KEY is required for GeminiProvider.")
        if not model or not model.strip():
            raise LLMConfigurationError("GEMINI_MODEL is required for GeminiProvider.")

        self._api_key = api_key.strip()
        self.model = model.strip()
        ordered_models = [self.model]
        for fm in fallback_models:
            cleaned = fm.strip()
            if cleaned and cleaned not in ordered_models:
                ordered_models.append(cleaned)
        self._models = tuple(ordered_models)
        self._rate_limiter = SlidingWindowRateLimiter(rpm_limit=rpm_limit)
        self._cache = cache
        self.max_retries = max(0, max_retries)
        self.default_temperature = default_temperature
        self.default_max_tokens = default_max_tokens
        self.default_timeout_s = default_timeout_s
        self._sleep = sleep_fn
        self._backoff_base_s = backoff_base_s
        self._max_retry_delay_s = max_retry_delay_s
        self._generate_fn = generate_fn
        self._client = client

    def _get_client(self) -> Any:
        if self._client is not None:
            return self._client
        try:
            from google import genai  # type: ignore[import-not-found]
        except ImportError as exc:
            raise LLMConfigurationError(
                "The 'google-genai' package is not installed. Run: pip install google-genai"
            ) from exc
        self._client = genai.Client(api_key=self._api_key)
        return self._client

    def _call_sdk(
        self,
        model_id: str,
        system_instruction: str,
        user_prompt: str,
        temperature: float,
        max_tokens: int,
        timeout_s: float,
    ) -> tuple[str, int | None, int | None, int | None]:
        if self._generate_fn is not None:
            return self._generate_fn(
                system_instruction, user_prompt, temperature, max_tokens, timeout_s
            )

        client = self._get_client()
        try:
            from google.genai import types  # type: ignore[import-not-found]

            config = types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
                max_output_tokens=max_tokens,
                response_mime_type="application/json",
                http_options=types.HttpOptions(timeout=int(timeout_s * 1000)),
            )
            response = client.models.generate_content(
                model=model_id,
                contents=user_prompt,
                config=config,
            )
        except LLMError:
            raise
        except Exception as exc:
            raise _classify_gemini_exception(exc, model_id) from exc

        text = getattr(response, "text", None) or ""
        usage = getattr(response, "usage_metadata", None)
        prompt_toks = getattr(usage, "prompt_token_count", None) if usage else None
        comp_toks = getattr(usage, "candidates_token_count", None) if usage else None
        total_toks = getattr(usage, "total_token_count", None) if usage else None
        return text, prompt_toks, comp_toks, total_toks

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
        eff_temp = self.default_temperature if temperature is None else temperature
        eff_max_tokens = self.default_max_tokens if max_tokens is None else max_tokens
        eff_timeout = self.default_timeout_s if timeout_s is None else timeout_s
        sys_instruction = f"{system_prompt}\n\n{build_schema_instruction(schema)}"

        # Check bounded TTL cache first to save quota on identical retries/re-runs
        cache_key = None
        if self._cache is not None:
            cache_key = BoundedTTLCache.make_key(
                self.provider_name, self.model, schema.__name__, system_prompt, user_prompt
            )
            cached = self._cache.get(cache_key)
            if cached is not None:
                parsed = schema.model_validate_json(cached)
                meta = LLMMetadata(
                    agent_id=agent_id,
                    provider=self.provider_name,
                    model=self.model,
                    latency_ms=0,
                    prompt_tokens=0,
                    completion_tokens=0,
                    total_tokens=0,
                    retry_count=0,
                    revision_number=revision_number,
                    succeeded=True,
                    timestamp=utc_now_iso(),
                )
                return StructuredLLMResult(
                    parsed=parsed, metadata=meta, raw_text=cached, attempts=[meta]
                )

        last_error: LLMError | None = None
        for model_idx, model_id in enumerate(self._models):
            for attempt in range(self.max_retries + 1):
                self._rate_limiter.acquire(self._sleep)
                started = time.monotonic()
                try:
                    raw_text, prompt_toks, comp_toks, total_toks = self._call_sdk(
                        model_id, sys_instruction, user_prompt, eff_temp, eff_max_tokens, eff_timeout
                    )
                    json_str = extract_json_object(raw_text)
                    try:
                        parsed = schema.model_validate_json(json_str)
                    except (ValidationError, ValueError) as exc:
                        raise LLMSchemaValidationError(
                            f"gemini output failed {schema.__name__} validation: {exc}"
                        ) from exc

                    if self._cache is not None and cache_key is not None:
                        self._cache.set(cache_key, json_str)

                    latency_ms = max(0, int((time.monotonic() - started) * 1000))
                    metadata = LLMMetadata(
                        agent_id=agent_id,
                        provider=self.provider_name,
                        model=model_id,
                        latency_ms=latency_ms,
                        prompt_tokens=prompt_toks,
                        completion_tokens=comp_toks,
                        total_tokens=total_toks,
                        retry_count=attempt,
                        revision_number=revision_number,
                        succeeded=True,
                        timestamp=utc_now_iso(),
                    )
                    return StructuredLLMResult(
                        parsed=parsed,
                        metadata=metadata,
                        raw_text=raw_text,
                        attempts=[metadata],
                    )
                except (LLMRateLimitError, LLMTransientError, LLMSchemaValidationError) as exc:
                    last_error = exc
                    if attempt < self.max_retries:
                        delay = min(self._backoff_base_s * (2**attempt), self._max_retry_delay_s)
                        if isinstance(exc, LLMRateLimitError):
                            delay = min(_extract_retry_delay_s(str(exc), delay), self._max_retry_delay_s)
                        if delay > 0:
                            self._sleep(delay)
                        continue
                    # Rotate to next Gemini model on 429/5xx if one exists
                    if model_idx + 1 < len(self._models):
                        break
                    raise
                except LLMConfigurationError as exc:
                    last_error = exc
                    # Rotate to next model on 404/unsupported model; fail immediately on bad API key
                    err_low = str(exc).lower()
                    if ("not found" in err_low or "unsupported" in err_low) and model_idx + 1 < len(self._models):
                        break
                    raise

        raise last_error or LLMError("gemini failed without a recorded error.")


class GroqProvider(BaseHTTPJSONProvider):
    """Groq API adapter (non-streaming JSON object mode)."""

    provider_name = "groq"
    endpoint_url = "https://api.groq.com/openai/v1/chat/completions"

    def __init__(
        self,
        *,
        api_key: str | None,
        model: str | None,
        max_retries: int = 2,
        default_temperature: float = 0.2,
        default_max_tokens: int = 2048,
        default_timeout_s: float = 60.0,
        http_post: HTTPPostFn | None = None,
        sleep_fn: SleepFn | None = None,
        backoff_base_s: float = 0.5,
    ) -> None:
        if not api_key or not api_key.strip():
            raise LLMConfigurationError("GROQ_API_KEY is required for GroqProvider.")
        self._api_key = api_key.strip()
        kwargs: dict[str, Any] = {}
        if sleep_fn is not None:
            kwargs["sleep_fn"] = sleep_fn
        super().__init__(
            model=model or "",
            max_retries=max_retries,
            default_temperature=default_temperature,
            default_max_tokens=default_max_tokens,
            default_timeout_s=default_timeout_s,
            http_post=http_post,
            backoff_base_s=backoff_base_s,
            **kwargs,
        )

    def _build_request(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[BaseModel],
        temperature: float,
        max_tokens: int,
    ) -> tuple[str, dict[str, str], dict[str, Any]]:
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
            "User-Agent": "ResearchGrid/1.0",
        }
        payload = {
            "model": self.model,
            "stream": False,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "response_format": {"type": "json_object"},
            "messages": [
                {
                    "role": "system",
                    "content": f"{system_prompt}\n\n{build_schema_instruction(schema)}",
                },
                {"role": "user", "content": user_prompt},
            ],
        }
        return self.endpoint_url, headers, payload

    def _parse_provider_response(
        self, response_json: dict[str, Any]
    ) -> tuple[str, int | None, int | None, int | None]:
        return _extract_openai_compatible(response_json)


class OllamaProvider(BaseHTTPJSONProvider):
    """Local Ollama offline fallback adapter (no API key required)."""

    provider_name = "ollama"

    def __init__(
        self,
        *,
        base_url: str = "http://localhost:11434",
        model: str | None,
        max_retries: int = 2,
        default_temperature: float = 0.2,
        default_max_tokens: int = 2048,
        default_timeout_s: float = 60.0,
        http_post: HTTPPostFn | None = None,
        sleep_fn: SleepFn | None = None,
        backoff_base_s: float = 0.5,
    ) -> None:
        self._endpoint_url = f"{base_url.rstrip('/')}/api/chat"
        kwargs: dict[str, Any] = {}
        if sleep_fn is not None:
            kwargs["sleep_fn"] = sleep_fn
        super().__init__(
            model=model or "",
            max_retries=max_retries,
            default_temperature=default_temperature,
            default_max_tokens=default_max_tokens,
            default_timeout_s=default_timeout_s,
            http_post=http_post,
            backoff_base_s=backoff_base_s,
            **kwargs,
        )

    def _build_request(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[BaseModel],
        temperature: float,
        max_tokens: int,
    ) -> tuple[str, dict[str, str], dict[str, Any]]:
        headers = {"Content-Type": "application/json"}
        payload = {
            "model": self.model,
            "stream": False,
            "format": "json",
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
            },
            "messages": [
                {
                    "role": "system",
                    "content": f"{system_prompt}\n\n{build_schema_instruction(schema)}",
                },
                {"role": "user", "content": user_prompt},
            ],
        }
        return self._endpoint_url, headers, payload

    def _parse_provider_response(
        self, response_json: dict[str, Any]
    ) -> tuple[str, int | None, int | None, int | None]:
        message = response_json.get("message") or {}
        content = message.get("content") or ""
        prompt_toks = response_json.get("prompt_eval_count")
        comp_toks = response_json.get("eval_count")
        total = (
            (prompt_toks + comp_toks)
            if (prompt_toks is not None and comp_toks is not None)
            else None
        )
        return content, prompt_toks, comp_toks, total
