"""Text generation: Gemini when configured, Ollama otherwise.

``LLMService`` is the only place that talks to a chat model. It offers two
calls, ``generate_text`` and ``generate_json``, and hides which engine answered:

* Ollama is the default local engine (``/api/chat``, with ``/api/generate`` as
  a fallback for very old servers).
* Gemini is optional. It is tried first when an API key is set and the
  ``google-genai`` package is importable; any failure falls through to Ollama.
  The SDK is imported lazily, so the backend starts without it.

Failures are raised as ``LLMError``. Callers decide what an honest fallback
looks like; this module never fabricates an answer.
"""
from __future__ import annotations

import json
import logging
import re
import threading

import requests

from config import Config

logger = logging.getLogger(__name__)

_CONNECT_TIMEOUT_SECONDS = 3.05
# Newer Gemini models spend part of the output budget on internal reasoning,
# so very small limits can return an empty answer. Never ask for less.
_GEMINI_MIN_OUTPUT_TOKENS = 1024
_GEMINI_MODELS_URL = "https://generativelanguage.googleapis.com/v1beta/models"
_JSON_FENCE_RE =re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)
_JSON_OBJECT_RE = re.compile(r"\{.*\}", re.DOTALL)
# Error text that means "this will not work until the config changes".
_PERMANENT_GEMINI_ERRORS = ("404", "not found", "not supported", "api key", "permission", "401", "403")


class LLMError(RuntimeError):
    """No engine produced a usable answer."""


def parse_json_object(text: str) -> dict:
    """Extract the JSON object from a model reply.

    Models wrap JSON in code fences or add a sentence around it even when told
    not to, so fences are stripped and, failing a direct parse, the outermost
    ``{...}`` is tried. Raises ``LLMError`` when no object can be decoded.
    """
    cleaned = _JSON_FENCE_RE.sub("", (text or "").strip())
    candidates = [cleaned]
    embedded = _JSON_OBJECT_RE.search(cleaned)
    if embedded:
        candidates.append(embedded.group(0))
    for candidate in candidates:
        try:
            value = json.loads(candidate)
        except ValueError:
            continue
        if isinstance(value, dict):
            return value
    raise LLMError("Model reply did not contain a JSON object")


class OllamaClient:
    """Minimal client for a local Ollama server."""

    name = "ollama"

    def __init__(self, base_url: str, model: str, timeout: float, session: requests.Session | None = None):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self._timeout = (_CONNECT_TIMEOUT_SECONDS, timeout)
        self._session = session or requests.Session()   # connection reuse
        self._use_generate_endpoint = False

    def generate(self, prompt: str, system: str | None, json_mode: bool, max_tokens: int | None) -> str:
        options = {"num_predict": max_tokens} if max_tokens else {}
        common: dict[str, object] = {"model": self.model, "stream": False, "options": options}
        if json_mode:
            common["format"] = "json"
        try:
            if not self._use_generate_endpoint:
                messages = [{"role": "system", "content": system}] if system else []
                messages.append({"role": "user", "content": prompt})
                response = self._session.post(
                    f"{self.base_url}/api/chat", json={**common, "messages": messages}, timeout=self._timeout
                )
                if response.status_code != 404 or "model" in response.text.lower():
                    return self._read(response, lambda data: (data.get("message") or {}).get("content"))
                self._use_generate_endpoint = True   # server predates /api/chat
            payload = {**common, "prompt": prompt, **({"system": system} if system else {})}
            response = self._session.post(
                f"{self.base_url}/api/generate", json=payload, timeout=self._timeout
            )
            return self._read(response, lambda data: data.get("response"))
        except requests.RequestException as error:
            raise LLMError(f"Ollama request failed: {error}") from error

    def reachable(self, timeout: float) -> bool:
        """Does the server answer? Lists the installed models; generates nothing."""
        try:
            return self._session.get(f"{self.base_url}/api/tags", timeout=(timeout, timeout)).ok
        except requests.RequestException:
            return False

    def _read(self, response: requests.Response, pick) -> str:
        if response.status_code == 404:
            raise LLMError(f"Ollama model '{self.model}' is not installed. Run: ollama pull {self.model}")
        response.raise_for_status()
        text = pick(response.json())
        if not isinstance(text, str) or not text.strip():
            raise LLMError("Ollama returned an empty reply")
        return text.strip()


class GeminiClient:
    """Gemini through the ``google-genai`` SDK (``from google import genai``).

    Uses the Interactions API (``client.interactions.create``), which is what
    Google's current documentation shows, and falls back to
    ``client.models.generate_content`` on SDK versions that lack it. Requests
    are sent with ``store=False`` so resume content is not retained as a
    server-side conversation.
    """

    name = "gemini"

    def __init__(self, api_key: str, model: str, timeout: float, thinking_level: str = ""):
        self.model = model
        self._api_key = api_key
        self._timeout = timeout
        self._thinking_level = thinking_level
        self._client = None
        self._types = None
        self._disabled_reason: str | None = None
        self._lock = threading.Lock()
        if api_key and not self._sdk_installed():
            self._disabled_reason = "google-genai is not installed (pip install google-genai)"
            logger.warning("Gemini API key is set but %s. Using Ollama only.", self._disabled_reason)

    @staticmethod
    def _sdk_installed() -> bool:
        try:
            from google import genai   # noqa: F401  (availability probe only)
        except ImportError:
            return False
        return True

    @property
    def available(self) -> bool:
        return bool(self._api_key) and self._disabled_reason is None

    def reachable(self, timeout: float) -> bool:
        """Does the API accept the key for this model? A metadata read, no tokens spent."""
        if not self.available:
            return False
        try:
            response = requests.get(
                f"{_GEMINI_MODELS_URL}/{self.model}",
                headers={"x-goog-api-key": self._api_key},
                timeout=(timeout, timeout),
            )
        except requests.RequestException:
            return False
        return response.ok

    def _ensure_client(self):
        with self._lock:
            if self._client is None:
                from google import genai
                from google.genai import types

                self._types = types
                self._client = genai.Client(
                    api_key=self._api_key,
                    http_options=types.HttpOptions(timeout=int(self._timeout * 1000)),
                )
        return self._client

    def generate(self, prompt: str, system: str | None, json_mode: bool, max_tokens: int | None) -> str:
        try:
            client = self._ensure_client()
            budget = max(max_tokens or 0, _GEMINI_MIN_OUTPUT_TOKENS)
            if hasattr(client, "interactions"):
                text = self._generate_interaction(client, prompt, system, json_mode, budget)
            else:
                text = self._generate_content(client, prompt, system, json_mode, budget)
        except Exception as error:   # SDK, HTTP and validation errors are unrelated types
            message = str(error)
            if any(marker in message.lower() for marker in _PERMANENT_GEMINI_ERRORS):
                self._disabled_reason = message
                logger.warning("Gemini disabled for this process: %s", message)
            raise LLMError(f"Gemini request failed: {message}") from error
        if not text or not text.strip():
            raise LLMError("Gemini returned an empty reply")
        return text.strip()

    def _generate_interaction(self, client, prompt, system, json_mode, budget) -> str | None:
        generation_config: dict[str, object] = {"max_output_tokens": budget}
        if self._thinking_level:
            generation_config["thinking_level"] = self._thinking_level
        body: dict[str, object] = {
            "model": self.model,
            "input": prompt,
            "generation_config": generation_config,
            "store": False,
        }
        if system:
            body["system_instruction"] = system
        if json_mode:
            body["response_format"] = {"type": "text", "mime_type": "application/json"}
        interaction = client.interactions.create(timeout=self._timeout, **body)
        return interaction.output_text

    def _generate_content(self, client, prompt, system, json_mode, budget) -> str | None:
        config = self._types.GenerateContentConfig(
            system_instruction=system,
            max_output_tokens=budget,
            response_mime_type="application/json" if json_mode else None,
        )
        return client.models.generate_content(model=self.model, contents=prompt, config=config).text


class LLMService:
    """Tries each available engine in order and returns the first good answer."""

    def __init__(self, ollama: OllamaClient, gemini: GeminiClient | None = None):
        self.ollama = ollama
        self.gemini = gemini

    @property
    def gemini_enabled(self) -> bool:
        return self.gemini is not None and self.gemini.available

    def _engines(self) -> list:
        return ([self.gemini] if self.gemini_enabled else []) + [self.ollama]

    def reachable(self, timeout: float = 1.5) -> bool:
        """Would a request be answered by some engine right now? Cheap, bounded probes."""
        return any(engine.reachable(timeout) for engine in self._engines())

    def _generate(self, prompt: str, system: str | None, json_mode: bool, max_tokens: int | None) -> str:
        errors: list[str] = []
        for engine in self._engines():
            try:
                return engine.generate(prompt, system, json_mode, max_tokens)
            except LLMError as error:
                logger.warning("%s", error)
                errors.append(str(error))
        raise LLMError("; ".join(errors))

    def generate_text(self, prompt: str, system: str | None = None, max_tokens: int | None = None) -> str:
        """Free-text completion. Raises ``LLMError`` if every engine fails."""
        return self._generate(prompt, system, False, max_tokens)

    def generate_json(self, prompt: str, system: str | None = None, max_tokens: int | None = None) -> dict:
        """Completion parsed as a JSON object. Raises ``LLMError`` on failure.

        The result is untrusted model output: callers must validate every field
        (see ``services/llm_validation.py``).
        """
        return parse_json_object(self._generate(prompt, system, True, max_tokens))


def build_llm_service() -> LLMService:
    """Create the service from ``Config`` (no network call is made here)."""
    ollama = OllamaClient(Config.OLLAMA_URL, Config.OLLAMA_MODEL, Config.LLM_TIMEOUT_SECONDS)
    gemini = None
    if Config.GEMINI_API_KEY:
        gemini = GeminiClient(
            Config.GEMINI_API_KEY, Config.AI_MODEL, Config.LLM_TIMEOUT_SECONDS,
            Config.GEMINI_THINKING_LEVEL,
        )
    else:
        logger.info("Gemini not configured. Using Ollama only.")
    return LLMService(ollama, gemini)


llm_service = build_llm_service()
