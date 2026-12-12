import sys
import types

import pytest
import requests

from rag.embeddings import (
    CachingEmbedder,
    EmbeddingError,
    GeminiEmbedder,
    OllamaEmbedder,
    build_embedder,
)
from tests.conftest import FakeEmbedder
from tests.fakes_http import FakeResponse, FakeSession


def _echo_embeddings(body):
    return FakeResponse(200, {"embeddings": [[float(len(text))] for text in body["input"]]})


# ------------------------------------------------------------------ Ollama
def test_ollama_batch_endpoint_and_nomic_prefixes():
    session = FakeSession({"/api/embed": _echo_embeddings})
    embedder = OllamaEmbedder("http://ollama:11434/", "nomic-embed-text", timeout=7, session=session)
    assert embedder.embed_documents(["abc", "de"]) == [[20.0], [19.0]]
    assert embedder.embed_queries(["q"]) == [[15.0]]
    url, body = session.calls[0]
    assert url == "http://ollama:11434/api/embed"
    assert body == {"model": "nomic-embed-text", "input": ["search_document: abc", "search_document: de"]}
    assert session.calls[1][1]["input"] == ["search_query: q"]
    assert len(session.calls) == 2                      # one HTTP call per batch
    assert session.timeouts[0][1] == 7


def test_ollama_other_models_get_no_prefix():
    session = FakeSession({"/api/embed": _echo_embeddings})
    OllamaEmbedder("http://o", "mxbai-embed-large", 5, session).embed_documents(["abc"])
    assert session.calls[0][1]["input"] == ["abc"]


def test_ollama_falls_back_to_legacy_endpoint_on_404_and_remembers():
    session = FakeSession({
        "/api/embed": FakeResponse(404, text="404 page not found"),
        "/api/embeddings": lambda body: FakeResponse(200, {"embedding": [1.0, 2.0]}),
    })
    embedder = OllamaEmbedder("http://o", "all-minilm", 5, session)
    assert embedder.embed_documents(["a", "b"]) == [[1.0, 2.0], [1.0, 2.0]]
    assert [url.rsplit("/", 1)[1] for url, _ in session.calls] == ["embed", "embeddings", "embeddings"]
    assert session.calls[1][1] == {"model": "all-minilm", "prompt": "a"}
    embedder.embed_queries(["c"])
    assert session.calls[-1][0].endswith("/api/embeddings") and len(session.calls) == 4


def test_ollama_missing_model_is_reported_not_retried_on_legacy():
    session = FakeSession({"/api/embed": FakeResponse(404, {"error": 'model "nomic-embed-text" not found'})})
    with pytest.raises(EmbeddingError, match="ollama pull nomic-embed-text"):
        OllamaEmbedder("http://o", "nomic-embed-text", 5, session).embed_documents(["a"])
    assert len(session.calls) == 1


@pytest.mark.parametrize("outcome", [
    requests.ConnectionError("refused"),
    requests.Timeout("slow"),
    FakeResponse(500, text="boom"),
    FakeResponse(200, {"embeddings": [[1.0]]}),          # wrong count for two inputs
    FakeResponse(200, {"unexpected": True}),
])
def test_ollama_failures_raise_embedding_error(outcome):
    embedder = OllamaEmbedder("http://o", "nomic-embed-text", 5, FakeSession({"/api/embed": outcome}))
    with pytest.raises(EmbeddingError):
        embedder.embed_documents(["a", "b"])


def test_ollama_empty_input_makes_no_request():
    session = FakeSession({})
    assert OllamaEmbedder("http://o", "nomic-embed-text", 5, session).embed_documents([]) == []
    assert session.calls == []


# ------------------------------------------------------------------- cache
def test_cache_never_embeds_the_same_text_twice():
    inner = FakeEmbedder()
    cached = CachingEmbedder(inner, max_entries=100)
    first = cached.embed_documents(["alpha", "beta", "alpha"])
    assert inner.document_calls == [["alpha", "beta"]]          # duplicate removed in-batch
    assert first[0] == first[2]
    second = cached.embed_documents(["beta", "gamma"])
    assert inner.document_calls == [["alpha", "beta"], ["gamma"]]
    assert second[0] == first[1]
    cached.embed_documents(["alpha", "beta", "gamma"])
    assert len(inner.document_calls) == 2                        # fully served from cache
    assert (cached.hits, cached.misses) == (4, 3)


def test_cache_keeps_documents_and_queries_apart():
    inner = FakeEmbedder()
    cached = CachingEmbedder(inner, max_entries=100)
    cached.embed_documents(["same text"])
    cached.embed_queries(["same text"])
    assert inner.document_calls == [["same text"]] and inner.query_calls == [["same text"]]


def test_cache_lru_eviction():
    inner = FakeEmbedder()
    cached = CachingEmbedder(inner, max_entries=2)
    cached.embed_documents(["a"])
    cached.embed_documents(["b"])
    cached.embed_documents(["a"])        # "a" is now most recent
    cached.embed_documents(["c"])        # evicts "b"
    cached.embed_documents(["a"])
    cached.embed_documents(["b"])
    assert inner.document_calls == [["a"], ["b"], ["c"], ["b"]]


def test_cache_splits_large_requests_into_batches():
    inner = FakeEmbedder()
    cached = CachingEmbedder(inner, max_entries=100, batch_size=3)
    vectors = cached.embed_documents([f"text {i}" for i in range(8)])
    assert [len(call) for call in inner.document_calls] == [3, 3, 2]
    assert len(vectors) == 8


def test_cache_does_not_store_failures():
    inner = FakeEmbedder()
    cached = CachingEmbedder(inner, max_entries=10)
    inner.fail = True
    with pytest.raises(EmbeddingError):
        cached.embed_documents(["a"])
    inner.fail = False
    assert len(cached.embed_documents(["a"])) == 1
    assert inner.document_calls == [["a"]]


# ------------------------------------------------------------------ Gemini
class _FakeGenaiModels:
    def __init__(self, log):
        self.log = log

    def embed_content(self, *, model, contents, config):
        self.log.append({"model": model, "contents": contents, "config": config})
        return types.SimpleNamespace(
            embeddings=[types.SimpleNamespace(values=[float(i), 1.0]) for i, _ in enumerate(contents)]
        )


def _install_fake_genai(monkeypatch, log):
    """Put a minimal fake ``google.genai`` in sys.modules."""
    fake_types = types.ModuleType("google.genai.types")
    fake_types.EmbedContentConfig = lambda **kwargs: kwargs
    fake_types.HttpOptions = lambda **kwargs: kwargs
    fake_genai = types.ModuleType("google.genai")
    fake_genai.types = fake_types

    def client(**kwargs):
        log.append({"client": kwargs})
        return types.SimpleNamespace(models=_FakeGenaiModels(log))

    fake_genai.Client = client
    fake_google = types.ModuleType("google")
    fake_google.genai = fake_genai
    monkeypatch.setitem(sys.modules, "google", fake_google)
    monkeypatch.setitem(sys.modules, "google.genai", fake_genai)
    monkeypatch.setitem(sys.modules, "google.genai.types", fake_types)


def test_gemini_embedder_uses_task_types_and_dimensions(monkeypatch):
    log = []
    _install_fake_genai(monkeypatch, log)
    embedder = GeminiEmbedder("key-123", "gemini-embedding-001", dimensions=768, timeout=12)
    assert embedder.embed_documents(["a", "b"]) == [[0.0, 1.0], [1.0, 1.0]]
    embedder.embed_queries(["q"])
    assert log[0] == {"client": {"api_key": "key-123", "http_options": {"timeout": 12000}}}
    assert log[1]["model"] == "gemini-embedding-001" and log[1]["contents"] == ["a", "b"]
    assert log[1]["config"] == {"task_type": "RETRIEVAL_DOCUMENT", "output_dimensionality": 768}
    assert log[2]["config"]["task_type"] == "RETRIEVAL_QUERY"
    assert sum("client" in entry for entry in log) == 1      # client created once


def test_gemini_embedder_without_sdk_raises_embedding_error(monkeypatch):
    monkeypatch.setitem(sys.modules, "google", None)          # makes "from google import genai" fail
    with pytest.raises(EmbeddingError, match="google-genai"):
        GeminiEmbedder("key", "gemini-embedding-001", 768, 5).embed_documents(["a"])


def test_gemini_embed_config_is_accepted_by_the_installed_sdk():
    genai_types = pytest.importorskip("google.genai.types")
    config = genai_types.EmbedContentConfig(task_type="RETRIEVAL_QUERY", output_dimensionality=768)
    assert config.task_type == "RETRIEVAL_QUERY" and config.output_dimensionality == 768
    assert "values" in genai_types.ContentEmbedding.model_fields
    assert "embeddings" in genai_types.EmbedContentResponse.model_fields


# ----------------------------------------------------------------- factory
def test_build_embedder_defaults_to_ollama_nomic(monkeypatch):
    from config import Config
    monkeypatch.setattr(Config, "EMBEDDING_PROVIDER", "ollama")
    monkeypatch.setattr(Config, "EMBEDDING_MODEL", "")
    assert build_embedder().name == "ollama:nomic-embed-text"


def test_build_embedder_gemini_needs_a_key(monkeypatch):
    from config import Config
    monkeypatch.setattr(Config, "EMBEDDING_PROVIDER", "gemini")
    monkeypatch.setattr(Config, "EMBEDDING_MODEL", "")
    monkeypatch.setattr(Config, "GEMINI_API_KEY", "")
    assert build_embedder() is None
    monkeypatch.setattr(Config, "GEMINI_API_KEY", "key")
    assert build_embedder().name == "gemini:gemini-embedding-001:768"
