"""TF-IDF cosine similarity between two texts, in pure Python.

This is the fallback "semantic" signal used when no embedding model is
reachable (Ollama not running, no Gemini key). It only understands shared
vocabulary, not meaning, so the pipeline labels results produced here with
``semantic_method = "tfidf"``.

Implemented without scikit-learn: for two documents the maths is a few lines,
and it keeps the dependency list small.
"""
from __future__ import annotations

import math
import re
from collections import Counter

# Tokens keep "+", "#" and "." so "c++", "c#" and "node.js" survive.
_TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9+#.]*[a-z0-9+#]|[a-z0-9]")

_STOPWORDS = frozenset("""
a an the and or but if then else for to of in on at by with from as is are was were be been being
this that these those it its we you they he she i our your their will would can could should may
might must have has had do does did not no nor so than too very into over under about above below
up down out off again further once here there when where why how all any both each few more most
other some such only own same just also etc per via who whom which what while during before after
""".split())


def _terms(text: str) -> list[str]:
    """Lower-cased unigrams (minus stopwords) plus adjacent bigrams."""
    tokens = [t for t in _TOKEN_RE.findall(text.lower()) if t not in _STOPWORDS]
    bigrams = [f"{a} {b}" for a, b in zip(tokens, tokens[1:])]
    return tokens + bigrams


def tfidf_cosine(text_a: str | None, text_b: str | None) -> float:
    """Cosine similarity (0..1) of the TF-IDF vectors of two texts.

    Uses sub-linear term frequency (1 + ln tf) and the smoothed IDF
    ln((1 + N) / (1 + df)) + 1 over the two-document corpus, so terms shared by
    both texts weigh less than a term unique to one of them but still count.
    """
    if not text_a or not text_b:
        return 0.0
    counts_a, counts_b = Counter(_terms(text_a)), Counter(_terms(text_b))
    if not counts_a or not counts_b:
        return 0.0

    def weights(counts: Counter[str], other: Counter[str]) -> dict[str, float]:
        # Document frequency is 2 when the other text also has the term, else 1.
        return {
            term: (1.0 + math.log(tf)) * (math.log(3.0 / (3.0 if term in other else 2.0)) + 1.0)
            for term, tf in counts.items()
        }

    vec_a, vec_b = weights(counts_a, counts_b), weights(counts_b, counts_a)
    dot = sum(weight * vec_b[term] for term, weight in vec_a.items() if term in vec_b)
    norm_a = math.sqrt(sum(w * w for w in vec_a.values()))
    norm_b = math.sqrt(sum(w * w for w in vec_b.values()))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)
