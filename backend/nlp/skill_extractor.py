"""Rule-based skill extraction against a fixed taxonomy.

This is deliberately not AI: it gives a deterministic, explainable list of
skills that works even when no LLM is reachable. It is used to

* fill ``parsed.skills`` for every resume,
* compute ``matched_skills`` / ``missing_skills`` between a resume and a job
  description (the same extractor runs on both, so the comparison is fair).

Matching is done with ONE precompiled alternation regex over the lower-cased
text instead of a regex per skill, so a resume is scanned once.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

TAXONOMY_PATH = Path(__file__).with_name("skill_taxonomy.json")

# Alternative spellings -> canonical taxonomy name. Only unambiguous aliases
# are listed ("cv" could be "curriculum vitae", "next" is an English word).
ALIASES: dict[str, str] = {
    "js": "javascript",
    "ts": "typescript",
    "golang": "go",
    "nodejs": "node.js",
    "node": "node.js",
    "reactjs": "react",
    "react.js": "react",
    "vuejs": "vue",
    "vue.js": "vue",
    "angularjs": "angular",
    "angular.js": "angular",
    "nextjs": "next.js",
    "nestjs": "nest.js",
    "expressjs": "express",
    "express.js": "express",
    "postgres": "postgresql",
    "mongo": "mongodb",
    "k8s": "kubernetes",
    "amazon web services": "aws",
    "google cloud platform": "gcp",
    "microsoft azure": "azure",
    "ml": "machine learning",
    "nlp": "natural language processing",
    "sklearn": "scikit-learn",
    "tailwindcss": "tailwind",
    "tailwind css": "tailwind",
    "restful api": "rest api",
    "rest apis": "rest api",
    "restful apis": "rest api",
    "ci cd": "ci/cd",
    "cicd": "ci/cd",
    "dotnet": ".net",
    "powerbi": "power bi",
    "pyspark": "apache spark",
    "spark": "apache spark",
    "huggingface": "hugging face",
    "llms": "llm",
    "large language models": "llm",
    "retrieval augmented generation": "rag",
    "retrieval-augmented generation": "rag",
}

# Surface forms that are also everyday English words (or a single letter).
# They are only accepted when they appear as an item in a list, e.g.
# "Languages: Python, Go and R" - never inside a sentence like "go to market".
# This trades a little recall for a lot of precision.
AMBIGUOUS: frozenset[str] = frozenset({
    "r", "go", "make", "less", "chef", "puppet", "express", "spring", "swift",
    "ember", "remix", "backbone", "sketch", "slack", "helm", "shell", "dart",
    "ids", "ips", "soc", "pip", "yarn", "ionic", "vagrant", "rag", "node", "spark",
})

# A skill must not be glued to other word characters. "+", "#" and "." are
# treated as word characters so "c" does not match inside "c++" and ".net"
# does not match inside "asp.net".
_LEFT = r"(?<![a-z0-9+#.])"
_RIGHT = r"(?![a-z0-9+#]|\.[a-z0-9])"

# List context for ambiguous skills: preceded by a line start (optionally a
# "- " bullet), a list separator or "and"/"or"; followed by a separator,
# "and"/"or", or the end of the line.
_LIST_LEFT = r"(?:^(?:[ \t]*-)?|(?<=[,;:|/(\[])|(?<=\band)|(?<=\bor))[ \t]*"
_LIST_RIGHT = r"(?=[ \t]*(?:[,;|/)\]]|\.?[ \t]*$)|[ \t]+(?:and|or)[ \t])"


def _alternation(terms: list[str]) -> str:
    # Longest first so "spring boot" wins over "spring".
    return "|".join(re.escape(term) for term in sorted(terms, key=len, reverse=True))


class SkillExtractor:
    """Finds taxonomy skills in free text."""

    def __init__(self, taxonomy: dict[str, list[str]]):
        self.taxonomy = {
            category: [skill.lower() for skill in skills]
            for category, skills in taxonomy.items()
        }
        canonical = {skill for skills in self.taxonomy.values() for skill in skills}
        # Surface form (what appears in text) -> canonical skill name.
        self._surface: dict[str, str] = {skill: skill for skill in canonical}
        self._surface.update({a: c for a, c in ALIASES.items() if c in canonical})

        plain = [s for s in self._surface if s not in AMBIGUOUS]
        ambiguous = [s for s in self._surface if s in AMBIGUOUS]
        self._plain_re = re.compile(f"{_LEFT}(?:{_alternation(plain)}){_RIGHT}")
        self._ambiguous_re = (
            re.compile(
                f"{_LIST_LEFT}{_LEFT}({_alternation(ambiguous)}){_RIGHT}{_LIST_RIGHT}",
                re.MULTILINE,
            )
            if ambiguous
            else None
        )

    def extract(self, text: str | None) -> list[str]:
        """Return the canonical skills mentioned in ``text``, sorted."""
        if not text:
            return []
        lowered = text.lower()
        found = {self._surface[m.group(0)] for m in self._plain_re.finditer(lowered)}
        if self._ambiguous_re is not None:
            found.update(self._scan_ambiguous(lowered))
        return sorted(found)

    def _scan_ambiguous(self, lowered: str) -> set[str]:
        """Collect ambiguous skills that appear as list items.

        The scan restarts right after each matched word (not after its trailing
        separator) so consecutive items like "go, r, rust" are all seen.
        """
        found: set[str] = set()
        position = 0
        while True:
            match = self._ambiguous_re.search(lowered, position)
            if match is None:
                return found
            found.add(self._surface[match.group(1)])
            position = match.end(1)

    def compare(self, resume_text: str, job_text: str) -> tuple[list[str], list[str]]:
        """Return ``(matched, missing)``: job skills found / not found in the resume."""
        resume_skills = set(self.extract(resume_text))
        job_skills = self.extract(job_text)
        matched = [skill for skill in job_skills if skill in resume_skills]
        missing = [skill for skill in job_skills if skill not in resume_skills]
        return matched, missing


@lru_cache(maxsize=1)
def get_skill_extractor() -> SkillExtractor:
    """Shared extractor built from the bundled taxonomy (loaded once)."""
    with TAXONOMY_PATH.open(encoding="utf-8") as handle:
        return SkillExtractor(json.load(handle))
