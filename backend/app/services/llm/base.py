"""Unified LLMProvider protocol, errors, config, and bounded-retry base class (ORCH-02)."""

from __future__ import annotations

import collections
import hashlib
import json
import os
import re
import threading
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
_RETRY_AFTER_MSG_RE = re.compile(r"try again in\s+([0-9]+(?:\.[0-9]+)?)\s*s", re.IGNORECASE)


def _extract_retry_delay_s(message: str, default_delay_s: float) -> float:
    """Honor provider-suggested wait times on HTTP 429 (bounded to 20s)."""
    match = _RETRY_AFTER_MSG_RE.search(message)
    if match:
        try:
            suggested = float(match.group(1)) + 0.5
            return min(max(suggested, default_delay_s), 20.0)
        except ValueError:
            return default_delay_s
    return default_delay_s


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
    req_headers = dict(headers)
    if not any(k.lower() == "user-agent" for k in req_headers):
        # Cloudflare in front of api.groq.com blocks Python-urllib's default UA (HTTP 403 / code 1010)
        req_headers["User-Agent"] = "ResearchGrid/1.0"
    encoded = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url=url, data=encoded, headers=req_headers, method="POST")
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

    app_env: str = "development"
    primary_provider: str = "gemini"
    failover_order: tuple[str, ...] = ("gemini", "groq", "ollama")

    gemini_enabled: bool = True
    gemini_api_key: str | None = None
    gemini_model: str | None = None
    gemini_fallback_models: tuple[str, ...] = ()
    gemini_rpm_limit: int = 10

    groq_enabled: bool = True
    groq_api_key: str | None = None
    groq_model: str | None = None

    ollama_enabled: bool = True
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str | None = None

    temperature: float = 0.2
    max_tokens: int = 2048
    timeout_s: float = 60.0
    max_retries: int = 2
    max_concurrent_requests: int = 2
    max_retry_delay_s: float = 20.0
    cache_enabled: bool = True
    cache_ttl_s: int = 600

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "LLMConfig":
        """Load LLMConfig from os.environ or an explicit mapping."""
        source = os.environ if env is None else env

        def _clean(key: str) -> str | None:
            val = source.get(key)
            if val is None:
                return None
            stripped = val.strip()
            if (
                len(stripped) >= 2
                and stripped[0] == stripped[-1]
                and stripped[0] in ('"', "'")
            ):
                stripped = stripped[1:-1].strip()
            return stripped or None

        def _bool(key: str, default: bool) -> bool:
            raw = _clean(key)
            if raw is None:
                return default
            return raw.lower() in ("1", "true", "yes", "on")

        app_env = (_clean("APP_ENV") or "development").lower()
        is_prod = app_env in ("production", "prod")

        # Support both canonical new names and legacy names seamlessly
        primary = (
            _clean("LLM_PRIMARY_PROVIDER")
            or _clean("LLM_PROVIDER")
            or "gemini"
        ).lower()

        raw_fallbacks = _clean("LLM_FALLBACK_PROVIDERS")
        raw_legacy_order = _clean("LLM_FAILOVER_ORDER")
        parsed_order: list[str] = []

        if raw_fallbacks is not None:
            parsed_order.append(primary)
            for p in raw_fallbacks.split(","):
                name = p.strip().lower()
                if name and name not in parsed_order:
                    parsed_order.append(name)
        elif raw_legacy_order is not None:
            for p in raw_legacy_order.split(","):
                name = p.strip().lower()
                if name and name not in parsed_order:
                    parsed_order.append(name)
        else:
            default_chain = ("gemini", "groq") if is_prod else ("gemini", "groq", "ollama")
            parsed_order.append(primary)
            for name in default_chain:
                if name not in parsed_order:
                    parsed_order.append(name)

        # In production/cloud, Ollama is disabled by default unless explicitly enabled
        ollama_default = not is_prod

        raw_gem_fb = _clean("GEMINI_FALLBACK_MODELS") or ""
        gem_fallbacks = tuple(
            m.strip() for m in raw_gem_fb.split(",") if m.strip()
        )

        return cls(
            app_env=app_env,
            primary_provider=primary,
            failover_order=tuple(parsed_order),
            gemini_enabled=_bool("GEMINI_ENABLED", True),
            gemini_api_key=_clean("GEMINI_API_KEY"),
            gemini_model=_clean("GEMINI_MODEL"),
            gemini_fallback_models=gem_fallbacks,
            gemini_rpm_limit=max(1, int(_clean("GEMINI_RPM_LIMIT") or "10")),
            groq_enabled=_bool("GROQ_ENABLED", True),
            groq_api_key=_clean("GROQ_API_KEY"),
            groq_model=_clean("GROQ_MODEL"),
            ollama_enabled=_bool("OLLAMA_ENABLED", ollama_default),
            ollama_base_url=(_clean("OLLAMA_BASE_URL") or "http://localhost:11434").rstrip("/"),
            ollama_model=_clean("OLLAMA_MODEL"),
            temperature=float(_clean("LLM_TEMPERATURE") or "0.2"),
            max_tokens=int(_clean("LLM_MAX_TOKENS") or "2048"),
            timeout_s=float(
                _clean("LLM_REQUEST_TIMEOUT_SECONDS")
                or _clean("LLM_TIMEOUT_SECONDS")
                or "60"
            ),
            max_retries=max(0, int(_clean("LLM_MAX_RETRIES") or "2")),
            max_concurrent_requests=max(1, int(_clean("LLM_MAX_CONCURRENT_REQUESTS") or "2")),
            max_retry_delay_s=max(1.0, float(_clean("LLM_MAX_RETRY_DELAY_SECONDS") or "20")),
            cache_enabled=_bool("LLM_CACHE_ENABLED", True),
            cache_ttl_s=max(0, int(_clean("LLM_CACHE_TTL_SECONDS") or "600")),
        )


# ---------------------------------------------------------------------------
# Lightweight Thread-Safe Rate Limiter & Bounded TTL Response Cache
# ---------------------------------------------------------------------------


class SlidingWindowRateLimiter:
    """Enforces a strict requests-per-minute cap without external infrastructure."""

    def __init__(self, rpm_limit: int = 10, window_s: float = 60.0) -> None:
        self._rpm_limit = max(1, rpm_limit)
        self._window_s = window_s
        self._timestamps: collections.deque[float] = collections.deque()
        self._lock = threading.Lock()

    def acquire(self, sleep_fn: Callable[[float], None] = time.sleep) -> float:
        """Block only as long as needed to stay within rpm_limit; returns seconds waited."""
        total_waited = 0.0
        while True:
            with self._lock:
                now = time.monotonic()
                cutoff = now - self._window_s
                while self._timestamps and self._timestamps[0] <= cutoff:
                    self._timestamps.popleft()
                if len(self._timestamps) < self._rpm_limit:
                    self._timestamps.append(now)
                    return total_waited
                wait_s = max(0.05, self._window_s - (now - self._timestamps[0]))
            sleep_fn(wait_s)
            total_waited += wait_s


class BoundedTTLCache:
    """Thread-safe bounded in-memory cache for validated structured LLM outputs."""

    def __init__(self, max_entries: int = 128, ttl_s: float = 600.0) -> None:
        self._max_entries = max(1, max_entries)
        self._ttl_s = max(0.0, ttl_s)
        self._store: collections.OrderedDict[str, tuple[float, Any]] = collections.OrderedDict()
        self._lock = threading.Lock()

    @staticmethod
    def make_key(
        provider: str,
        model: str,
        schema_name: str,
        system_prompt: str,
        user_prompt: str,
    ) -> str:
        digest = hashlib.sha256()
        for part in (provider, model, schema_name, system_prompt, user_prompt):
            digest.update(part.encode("utf-8", errors="replace"))
            digest.update(b"\x00")
        return digest.hexdigest()

    def get(self, key: str) -> Any | None:
        if self._ttl_s <= 0:
            return None
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if time.monotonic() >= expires_at:
                del self._store[key]
                return None
            self._store.move_to_end(key)
            return value

    def set(self, key: str, value: Any) -> None:
        if self._ttl_s <= 0:
            return
        with self._lock:
            self._store[key] = (time.monotonic() + self._ttl_s, value)
            self._store.move_to_end(key)
            while len(self._store) > self._max_entries:
                self._store.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()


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
                    detail = http_resp.body.strip()[:200]
                    if http_resp.status_code == 403 and "1010" in detail:
                        raise LLMConfigurationError(
                            f"{self.provider_name} request blocked by gateway/WAF "
                            f"(HTTP 403: {detail}). Check User-Agent or network policy."
                        )
                    suffix = f": {detail}" if detail else "."
                    raise LLMConfigurationError(
                        f"{self.provider_name} authentication failed "
                        f"(HTTP {http_resp.status_code}){suffix}"
                    )
                if http_resp.status_code >= 400:
                    if http_resp.status_code == 400 and "json_validate_failed" in http_resp.body:
                        raise LLMSchemaValidationError(
                            f"{self.provider_name} JSON validation failed (HTTP 400): "
                            f"{http_resp.body[:300]}"
                        )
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
                    if isinstance(exc, LLMRateLimitError):
                        delay = _extract_retry_delay_s(str(exc), delay)
                    if delay > 0:
                        self._sleep(delay)
                    continue
                raise
            except LLMConfigurationError:
                raise

        raise last_error or LLMError(f"{self.provider_name} failed without a recorded error.")
