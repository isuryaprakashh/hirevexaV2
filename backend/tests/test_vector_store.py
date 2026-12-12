import math

import pytest

import rag.vector_store as vector_store
from rag.vector_store import IndexCache, VectorIndex, normalise


@pytest.fixture(params=["numpy", "pure_python"])
def backend(request, monkeypatch):
    """Run every index test with and without NumPy."""
    if request.param == "pure_python":
        monkeypatch.setattr(vector_store, "np", None)
    elif vector_store.np is None:
        pytest.skip("numpy not installed")
    return request.param


def test_normalise():
    assert normalise([3.0, 4.0]) == [0.6, 0.8]
    assert normalise([0.0, 0.0]) == [0.0, 0.0]


def test_search_returns_top_k_by_cosine(backend):
    index = VectorIndex(["x", "y", "diag"], [[10, 0], [0, 0.5], [3, 3]])
    results = index.search([1, 0.1], k=2)
    assert [item for item, _ in results] == ["x", "diag"]
    assert results[0][1] == pytest.approx(1 / math.sqrt(1.01), abs=1e-5)
    assert results[0][1] > results[1][1]


def test_vector_length_does_not_affect_score(backend):
    index = VectorIndex(["a"], [[2, 2]])
    assert index.search([100, 100], 1)[0][1] == pytest.approx(1.0, abs=1e-6)
    assert index.search([-1, -1], 1)[0][1] == pytest.approx(-1.0, abs=1e-6)


def test_best_matches_batches_queries(backend):
    index = VectorIndex(["x", "y"], [[1, 0], [0, 1]])
    assert [item for item, _ in index.best_matches([[0.9, 0.1], [0.2, 0.8], [1, 0]])] == ["x", "y", "x"]


def test_k_larger_than_index_and_zero_k(backend):
    index = VectorIndex(["x", "y"], [[1, 0], [0, 1]])
    assert len(index.search([1, 0], k=10)) == 2
    assert index.search([1, 0], k=0) == []


def test_empty_index_and_zero_vectors(backend):
    empty = VectorIndex([], [])
    assert len(empty) == 0 and empty.search([1, 0], 3) == [] and empty.best_matches([]) == []
    index = VectorIndex(["zero", "x"], [[0, 0], [1, 0]])
    assert index.search([1, 0], 1)[0][0] == "x"


def test_shape_errors(backend):
    with pytest.raises(ValueError):
        VectorIndex(["a"], [[1, 0], [0, 1]])
    with pytest.raises(ValueError):
        VectorIndex(["a", "b"], [[1, 0], [0, 1, 2]])
    with pytest.raises(ValueError):
        VectorIndex(["a"], [[1, 0]]).search([1, 0, 0], 1)


def test_numpy_and_pure_python_agree(monkeypatch):
    if vector_store.np is None:
        pytest.skip("numpy not installed")
    vectors = [[0.3, -1.2, 4.0], [2.0, 0.1, 0.4], [-1.0, -1.0, 0.5]]
    queries = [[1.0, 0.0, 2.0], [0.2, 0.2, 0.2]]
    with_numpy = VectorIndex("abc", vectors).similarities(queries)
    monkeypatch.setattr(vector_store, "np", None)
    without = VectorIndex("abc", vectors).similarities(queries)
    for row_a, row_b in zip(with_numpy, without):
        assert row_a == pytest.approx(row_b, abs=1e-5)


def test_index_cache_builds_once_and_evicts_least_recently_used():
    cache: IndexCache[str] = IndexCache(max_entries=2)
    built = []

    def builder(name):
        return lambda: built.append(name) or name.upper()

    assert cache.get_or_build("a", builder("a")) == "A"
    assert cache.get_or_build("a", builder("a")) == "A"
    assert built == ["a"]
    cache.get_or_build("b", builder("b"))
    cache.get_or_build("a", builder("a"))       # refresh "a"
    cache.get_or_build("c", builder("c"))       # evicts "b"
    assert len(cache) == 2
    cache.get_or_build("a", builder("a"))
    cache.get_or_build("b", builder("b"))
    assert built == ["a", "b", "c", "b"]


def test_index_cache_does_not_store_failed_builds():
    cache: IndexCache[str] = IndexCache(max_entries=2)

    def boom():
        raise RuntimeError("no")

    with pytest.raises(RuntimeError):
        cache.get_or_build("a", boom)
    assert len(cache) == 0
    assert cache.get_or_build("a", lambda: "ok") == "ok"
