"""Unified LLMProvider protocol, errors, config, and bounded-retry base class (ORCH-02)."""

from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Callable, Generic, Mapping, Protocol, TypeVar

from pydantic import BaseModel, ValidationError

from app.schemas.base import utc_now_iso
from app.schemas.enums import AgentId
from app.schemas.envelopes import LLMMetadata

T = TypeVar("T", bound=BaseModel)

_CODE_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)\s*```", re.IGNORECASE)


# ---------------------------------------------------------------------------
# Explicit Exceptions (never swallow errors or fabricate outputs)
# ---------------------------------------------------------------------------


class LLMError(RuntimeError):
    """Base exception for all LLM provider errors."""


class LLMConfigurationError(LLMError):
    """Raised when required provider credentials or model IDs are missing."""


class LLMTransientError(LLMError):
    """Raised on transient network, timeout, or HTTP 5xx failures."""


class LLMRateLimitError(LLMTransientError):
    """Raised on HTTP 429 rate-limit responses."""


class LLMSchemaValidationError(LLMError):
    """Raised when an LLM response fails Pydantic schema validation."""


class LLMAllProvidersFailedError(LLMError):
    """Raised when every configured provider in the failover chain fails."""

    def __init__(self, message: str, attempts: list[LLMMetadata] | None = None) -> None:
        super().__init__(message)
        self.attempts: list[LLMMetadata] = attempts or []


# ---------------------------------------------------------------------------
# HTTP Transport Contract (injectable for deterministic unit testing)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class HTTPResponse:
    """Minimal HTTP response returned by the transport function."""

    status_code: int
    body: str


HTTPPostFn = Callable[[str, dict[str, str], dict[str, Any], float], HTTPResponse]


def default_http_post(
    url: str,
    headers: dict[str, str],
    payload: dict[str, Any],
    timeout_s: float,
) -> HTTPResponse:
    """Send a non-streaming JSON POST request using Python stdlib urllib."""
    encoded = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url=url, data=encoded, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return HTTPResponse(status_code=int(resp.status), body=raw)
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace") if exc.fp else ""
        return HTTPResponse(status_code=int(exc.code), body=body)
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise LLMTransientError(f"Network/timeout error calling {url}: {exc}") from exc


# ---------------------------------------------------------------------------
# Environment Configuration (strictly from env vars — no hardcoded secrets/models)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class LLMConfig:
    """Configuration loaded strictly from environment variables (.env.example)."""

    primary_provider: str = "groq"
    failover_order: tuple[str, ...] = ("groq", "ollama")

    groq_api_key: str | None = None
    groq_model: str | None = None

    openai_api_key: str | None = None
    openai_model: str | None = None

    anthropic_api_key: str | None = None
    anthropic_model: str | None = None

    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str | None = None

    temperature: float = 0.2
    max_tokens: int = 2048
    timeout_s: float = 60.0
    max_retries: int = 2

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "LLMConfig":
        """Load LLMConfig from os.environ or an explicit mapping."""
        source = os.environ if env is None else env

        def _clean(key: str) -> str | None:
            val = source.get(key)
            if val is None:
                return None
            stripped = val.strip()
            return stripped or None

        raw_order = _clean("LLM_FAILOVER_ORDER") or ""
        parsed_order = tuple(
            p.strip().lower() for p in raw_order.split(",") if p.strip()
        )
        primary = (_clean("LLM_PROVIDER") or "groq").lower()
        if not parsed_order:
            parsed_order = (primary,)

        return cls(
            primary_provider=primary,
            failover_order=parsed_order,
            groq_api_key=_clean("GROQ_API_KEY"),
            groq_model=_clean("GROQ_MODEL"),
            openai_api_key=_clean("OPENAI_API_KEY"),
            openai_model=_clean("OPENAI_MODEL"),
            anthropic_api_key=_clean("ANTHROPIC_API_KEY"),
            anthropic_model=_clean("ANTHROPIC_MODEL"),
            ollama_base_url=(_clean("OLLAMA_BASE_URL") or "http://localhost:11434").rstrip("/"),
            ollama_model=_clean("OLLAMA_MODEL"),
            temperature=float(_clean("LLM_TEMPERATURE") or "0.2"),
            max_tokens=int(_clean("LLM_MAX_TOKENS") or "2048"),
            timeout_s=float(_clean("LLM_TIMEOUT_SECONDS") or "60"),
            max_retries=max(0, int(_clean("LLM_MAX_RETRIES") or "2")),
        )


# ---------------------------------------------------------------------------
# Result Envelope & Protocol Contract (architecture.md Section 8)
# ---------------------------------------------------------------------------


@dataclass
class StructuredLLMResult(Generic[T]):
    """Validated structured output paired with execution metadata."""

    parsed: T
    metadata: LLMMetadata
    raw_text: str = ""
    attempts: list[LLMMetadata] = field(default_factory=list)


class LLMProvider(Protocol):
    """Canonical provider-independent LLM interface (architecture.md Section 8)."""

    provider_name: str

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
    ) -> StructuredLLMResult[T]: ...


# ---------------------------------------------------------------------------
# JSON Extraction & Base Provider with Bounded Retries
# ---------------------------------------------------------------------------


def extract_json_object(raw_text: str) -> str:
    """Extract a JSON string from plain text or a fenced Markdown JSON block."""
    text = raw_text.strip()
    if not text:
        return text
    match = _CODE_FENCE_RE.search(text)
    if match:
        return match.group(1).strip()
    return text


def build_schema_instruction(schema: type[BaseModel]) -> str:
    """Build a concise JSON schema instruction for structured-output prompts."""
    schema_json = json.dumps(schema.model_json_schema(), ensure_ascii=False)
    return (
        "Respond ONLY with a single valid JSON object matching this exact JSON Schema "
        f"(no markdown, no commentary, no extra keys):\n{schema_json}"
    )


SleepFn = Callable[[float], None]


class BaseHTTPJSONProvider:
    """Shared non-streaming JSON transport with bounded retries and telemetry."""

    provider_name: str

    def __init__(
        self,
        *,
        model: str,
        max_retries: int = 2,
        default_temperature: float = 0.2,
        default_max_tokens: int = 2048,
        default_timeout_s: float = 60.0,
        http_post: HTTPPostFn | None = None,
        sleep_fn: SleepFn = time.sleep,
        backoff_base_s: float = 0.5,
    ) -> None:
        if not model or not model.strip():
            raise LLMConfigurationError(
                f"Model ID is required for provider '{self.provider_name}'. "
                "Set the corresponding *_MODEL environment variable."
            )
        self.model = model.strip()
        self.max_retries = max(0, max_retries)
        self.default_temperature = default_temperature
        self.default_max_tokens = default_max_tokens
        self.default_timeout_s = default_timeout_s
        self._http_post = http_post or default_http_post
        self._sleep = sleep_fn
        self._backoff_base_s = backoff_base_s

    def _build_request(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[BaseModel],
        temperature: float,
        max_tokens: int,
    ) -> tuple[str, dict[str, str], dict[str, Any]]:
        raise NotImplementedError

    def _parse_provider_response(
        self, response_json: dict[str, Any]
    ) -> tuple[str, int | None, int | None, int | None]:
        """Return (raw_text, prompt_tokens, completion_tokens, total_tokens)."""
        raise NotImplementedError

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

        url, headers, payload = self._build_request(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema=schema,
            temperature=eff_temp,
            max_tokens=eff_max_tokens,
        )

        last_error: LLMError | None = None
        for attempt in range(self.max_retries + 1):
            started = time.monotonic()
            try:
                http_resp = self._http_post(url, headers, payload, eff_timeout)
                if http_resp.status_code == 429:
                    raise LLMRateLimitError(
                        f"{self.provider_name} rate limited (HTTP 429): {http_resp.body[:300]}"
                    )
                if http_resp.status_code >= 500:
                    raise LLMTransientError(
                        f"{self.provider_name} server error (HTTP {http_resp.status_code}): "
                        f"{http_resp.body[:300]}"
                    )
                if http_resp.status_code in (401, 403):
                    raise LLMConfigurationError(
                        f"{self.provider_name} authentication failed (HTTP {http_resp.status_code})."
                    )
                if http_resp.status_code >= 400:
                    raise LLMError(
                        f"{self.provider_name} request failed (HTTP {http_resp.status_code}): "
                        f"{http_resp.body[:300]}"
                    )

                try:
                    response_json = json.loads(http_resp.body)
                except json.JSONDecodeError as exc:
                    raise LLMSchemaValidationError(
                        f"{self.provider_name} returned invalid JSON envelope: {exc}"
                    ) from exc

                raw_text, prompt_toks, comp_toks, total_toks = self._parse_provider_response(
                    response_json
                )
                json_str = extract_json_object(raw_text)
                try:
                    parsed = schema.model_validate_json(json_str)
                except (ValidationError, ValueError) as exc:
                    raise LLMSchemaValidationError(
                        f"{self.provider_name} output failed {schema.__name__} validation: {exc}"
                    ) from exc

                latency_ms = max(0, int((time.monotonic() - started) * 1000))
                metadata = LLMMetadata(
                    agent_id=agent_id,
                    provider=self.provider_name,
                    model=self.model,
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
                    delay = self._backoff_base_s * (2**attempt)
                    if delay > 0:
                        self._sleep(delay)
                    continue
                raise
            except LLMConfigurationError:
                raise

        raise last_error or LLMError(f"{self.provider_name} failed without a recorded error.")
