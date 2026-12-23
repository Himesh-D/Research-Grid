"""Mocked unit tests for unified LLMProvider service & adapters (ORCH-02)."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.schemas import AgentId, ResearchPlan  # noqa: E402
from app.services.llm import (  # noqa: E402
    FailoverLLMProvider,
    GroqProvider,
    HTTPResponse,
    LLMAllProvidersFailedError,
    LLMConfig,
    LLMConfigurationError,
    LLMSchemaValidationError,
    OllamaProvider,
    create_llm_client,
    create_provider,
    extract_json_object,
    get_configured_providers_summary,
)

VALID_PLAN_DICT = {
    "domain": "Education",
    "objectives": ["Measure correlation between study time and final grade"],
    "scope": "Observational cross-sectional analysis",
    "required_tasks": ["literature", "data", "hypothesis", "experiment", "critic", "report"],
    "search_keywords": ["study time", "academic performance"],
    "is_supported": True,
    "unsupported_reason": None,
    "warnings": [],
}


def _openai_compatible_body(
    content: str, prompt_tokens: int = 12, completion_tokens: int = 34
) -> str:
    return json.dumps(
        {
            "choices": [{"message": {"content": content}}],
            "usage": {
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": prompt_tokens + completion_tokens,
            },
        }
    )


def _ollama_body(content: str, prompt_eval: int = 8, eval_count: int = 16) -> str:
    return json.dumps(
        {
            "message": {"content": content},
            "prompt_eval_count": prompt_eval,
            "eval_count": eval_count,
        }
    )


class TestLLMConfigAndHelpers(unittest.TestCase):
    def test_from_env_matches_template_names(self) -> None:
        cfg = LLMConfig.from_env(
            {
                "LLM_PROVIDER": "groq",
                "LLM_FAILOVER_ORDER": "groq, ollama",
                "GROQ_API_KEY": "test-groq-key",
                "GROQ_MODEL": "groq-test-model",
                "OLLAMA_BASE_URL": "http://127.0.0.1:11434/",
                "OLLAMA_MODEL": "local-test-model",
                "LLM_TEMPERATURE": "0.1",
                "LLM_MAX_TOKENS": "1024",
                "LLM_TIMEOUT_SECONDS": "30",
                "LLM_MAX_RETRIES": "3",
            }
        )
        self.assertEqual(cfg.primary_provider, "groq")
        self.assertEqual(cfg.failover_order, ("groq", "ollama"))
        self.assertEqual(cfg.ollama_base_url, "http://127.0.0.1:11434")
        self.assertEqual(cfg.temperature, 0.1)
        self.assertEqual(cfg.max_tokens, 1024)
        self.assertEqual(cfg.timeout_s, 30.0)
        self.assertEqual(cfg.max_retries, 3)

    def test_health_summary_never_exposes_secrets(self) -> None:
        secret = "gsk-SUPER-SECRET-TOKEN"
        cfg = LLMConfig(groq_api_key=secret, groq_model="model-x")
        summary = get_configured_providers_summary(cfg)
        serialized = json.dumps(summary)
        self.assertNotIn(secret, serialized)
        self.assertTrue(summary["groq"]["configured"])
        self.assertEqual(set(summary.keys()), {"gemini", "groq", "ollama"})

    def test_extract_json_object_handles_code_fence(self) -> None:
        raw = '```json\n{"domain": "Education"}\n```'
        self.assertEqual(extract_json_object(raw), '{"domain": "Education"}')


class TestProviderAdapters(unittest.TestCase):
    def test_missing_keys_or_models_raise_configuration_error(self) -> None:
        with self.assertRaises(LLMConfigurationError):
            GroqProvider(api_key=None, model="test-model")
        with self.assertRaises(LLMConfigurationError):
            GroqProvider(api_key="test-key", model="")
        with self.assertRaises(LLMConfigurationError):
            OllamaProvider(model="")
        with self.assertRaises(LLMConfigurationError):
            create_provider("openai")
        with self.assertRaises(LLMConfigurationError):
            create_provider("anthropic")

    def test_supported_providers_parse_structured_output_non_streaming(self) -> None:
        valid_json = json.dumps(VALID_PLAN_DICT)

        cases: list[tuple[str, Any, str]] = [
            (
                "groq",
                lambda fn: GroqProvider(api_key="k", model="m-groq", http_post=fn),
                _openai_compatible_body(valid_json),
            ),
            (
                "ollama",
                lambda fn: OllamaProvider(model="m-ollama", http_post=fn),
                _ollama_body(valid_json),
            ),
        ]

        for name, factory, body in cases:
            with self.subTest(provider=name):
                captured_payloads: list[dict[str, Any]] = []

                def fake_post(
                    url: str,
                    headers: dict[str, str],
                    payload: dict[str, Any],
                    timeout_s: float,
                    _body: str = body,
                ) -> HTTPResponse:
                    captured_payloads.append(payload)
                    return HTTPResponse(status_code=200, body=_body)

                provider = factory(fake_post)
                result = provider.generate_structured(
                    system_prompt="Plan the research.",
                    user_prompt="Does study time correlate with grades?",
                    schema=ResearchPlan,
                    agent_id=AgentId.RESEARCH_LEAD,
                )
                self.assertEqual(result.parsed.domain, "Education")
                self.assertEqual(result.metadata.provider, name)
                self.assertTrue(result.metadata.succeeded)
                self.assertEqual(result.metadata.retry_count, 0)
                self.assertIsNotNone(result.metadata.total_tokens)
                self.assertFalse(captured_payloads[0]["stream"])

    def test_retries_on_429_and_succeeds(self) -> None:
        responses = iter(
            [
                HTTPResponse(status_code=429, body="rate limit"),
                HTTPResponse(
                    status_code=200, body=_openai_compatible_body(json.dumps(VALID_PLAN_DICT))
                ),
            ]
        )
        sleeps: list[float] = []

        provider = GroqProvider(
            api_key="k",
            model="m",
            max_retries=2,
            http_post=lambda u, h, p, t: next(responses),
            sleep_fn=sleeps.append,
            backoff_base_s=0.1,
        )
        result = provider.generate_structured(
            system_prompt="sys", user_prompt="usr", schema=ResearchPlan
        )
        self.assertEqual(result.metadata.retry_count, 1)
        self.assertEqual(sleeps, [0.1])

    def test_retries_on_schema_error_then_raises(self) -> None:
        sleeps: list[float] = []
        provider = GroqProvider(
            api_key="k",
            model="m",
            max_retries=2,
            http_post=lambda u, h, p, t: HTTPResponse(
                status_code=200, body=_openai_compatible_body('{"unexpected_field": 123}')
            ),
            sleep_fn=sleeps.append,
            backoff_base_s=0.1,
        )
        with self.assertRaises(LLMSchemaValidationError):
            provider.generate_structured(
                system_prompt="sys", user_prompt="usr", schema=ResearchPlan
            )
        self.assertEqual(len(sleeps), 2)

    def test_failover_falls_back_to_ollama(self) -> None:
        groq = GroqProvider(
            api_key="k",
            model="m-groq",
            max_retries=0,
            http_post=lambda u, h, p, t: HTTPResponse(status_code=503, body="down"),
        )
        ollama = OllamaProvider(
            model="m-ollama",
            max_retries=0,
            http_post=lambda u, h, p, t: HTTPResponse(
                status_code=200, body=_ollama_body(json.dumps(VALID_PLAN_DICT))
            ),
        )
        client = FailoverLLMProvider([groq, ollama])
        result = client.generate_structured(
            system_prompt="sys", user_prompt="usr", schema=ResearchPlan
        )
        self.assertEqual(result.metadata.provider, "ollama")
        self.assertEqual(len(result.attempts), 2)
        self.assertFalse(result.attempts[0].succeeded)
        self.assertTrue(result.attempts[1].succeeded)

    def test_failover_raises_when_all_fail(self) -> None:
        from app.services.llm import reset_provider_telemetry

        reset_provider_telemetry()
        groq = GroqProvider(
            api_key="k",
            model="m-groq",
            max_retries=0,
            http_post=lambda u, h, p, t: HTTPResponse(status_code=503, body="down"),
        )
        ollama = OllamaProvider(
            model="m-ollama",
            max_retries=0,
            http_post=lambda u, h, p, t: HTTPResponse(status_code=500, body="offline"),
        )
        client = FailoverLLMProvider([groq, ollama])
        with self.assertRaises(LLMAllProvidersFailedError) as ctx:
            client.generate_structured(
                system_prompt="sys", user_prompt="usr", schema=ResearchPlan
            )
        self.assertEqual(len(ctx.exception.attempts), 2)

    def test_create_llm_client_skips_unconfigured_failover_entries(self) -> None:
        cfg = LLMConfig(
            failover_order=("groq", "ollama"),
            groq_api_key=None,
            groq_model=None,
            ollama_model="m-ollama",
        )
        client = create_llm_client(
            config=cfg,
            http_post=lambda u, h, p, t: HTTPResponse(
                status_code=200, body=_ollama_body(json.dumps(VALID_PLAN_DICT))
            ),
        )
        self.assertEqual(client.provider_name, "ollama")

    def test_groq_sends_user_agent_header(self) -> None:
        captured_headers: list[dict[str, str]] = []

        def fake_post(
            url: str,
            headers: dict[str, str],
            payload: dict[str, Any],
            timeout_s: float,
        ) -> HTTPResponse:
            captured_headers.append(headers)
            return HTTPResponse(
                status_code=200, body=_openai_compatible_body(json.dumps(VALID_PLAN_DICT))
            )

        provider = GroqProvider(api_key="k", model="m-groq", http_post=fake_post)
        provider.generate_structured(
            system_prompt="sys", user_prompt="usr", schema=ResearchPlan
        )
        self.assertIn("User-Agent", captured_headers[0])
        self.assertTrue(captured_headers[0]["User-Agent"].startswith("ResearchGrid/"))

    def test_cloudflare_1010_classified_distinctly_from_auth_error(self) -> None:
        provider = GroqProvider(
            api_key="k",
            model="m-groq",
            max_retries=0,
            http_post=lambda u, h, p, t: HTTPResponse(status_code=403, body="error code: 1010"),
        )
        with self.assertRaises(LLMConfigurationError) as ctx:
            provider.generate_structured(
                system_prompt="sys", user_prompt="usr", schema=ResearchPlan
            )
        self.assertIn("1010", str(ctx.exception))
        self.assertIn("gateway/WAF", str(ctx.exception))

    def test_from_env_strips_surrounding_quotes(self) -> None:
        cfg = LLMConfig.from_env(
            {
                "GROQ_MODEL": '"openai/gpt-oss-120b"',
                "OLLAMA_MODEL": "'llama3.2:1b'",
            }
        )
        self.assertEqual(cfg.groq_model, "openai/gpt-oss-120b")
        self.assertEqual(cfg.ollama_model, "llama3.2:1b")


if __name__ == "__main__":
    unittest.main()
