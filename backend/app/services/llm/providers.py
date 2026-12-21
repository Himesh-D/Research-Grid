"""Provider adapters for Groq, OpenAI, Anthropic, and Ollama (ORCH-02)."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from .base import (
    BaseHTTPJSONProvider,
    HTTPPostFn,
    LLMConfigurationError,
    SleepFn,
    build_schema_instruction,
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


class OpenAIProvider(BaseHTTPJSONProvider):
    """OpenAI Chat Completions adapter (non-streaming JSON object mode)."""

    provider_name = "openai"
    endpoint_url = "https://api.openai.com/v1/chat/completions"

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
            raise LLMConfigurationError("OPENAI_API_KEY is required for OpenAIProvider.")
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


class AnthropicProvider(BaseHTTPJSONProvider):
    """Anthropic Messages API adapter (non-streaming structured JSON prompt)."""

    provider_name = "anthropic"
    endpoint_url = "https://api.anthropic.com/v1/messages"
    api_version = "2023-06-01"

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
            raise LLMConfigurationError("ANTHROPIC_API_KEY is required for AnthropicProvider.")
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
            "x-api-key": self._api_key,
            "anthropic-version": self.api_version,
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model,
            "stream": False,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "system": f"{system_prompt}\n\n{build_schema_instruction(schema)}",
            "messages": [{"role": "user", "content": user_prompt}],
        }
        return self.endpoint_url, headers, payload

    def _parse_provider_response(
        self, response_json: dict[str, Any]
    ) -> tuple[str, int | None, int | None, int | None]:
        blocks = response_json.get("content") or []
        text_parts = [
            b.get("text", "") for b in blocks if isinstance(b, dict) and b.get("type") == "text"
        ]
        usage = response_json.get("usage") or {}
        in_toks = usage.get("input_tokens")
        out_toks = usage.get("output_tokens")
        total = (in_toks + out_toks) if (in_toks is not None and out_toks is not None) else None
        return "".join(text_parts), in_toks, out_toks, total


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
