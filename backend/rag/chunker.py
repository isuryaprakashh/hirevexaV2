"""Split a parsed resume into section-aware chunks for embedding.

Why chunk at all: one vector for a whole resume averages everything together,
so "5 years of Kubernetes" and "plays the violin" blur into the same point.
Small chunks keep each fact findable.

Why section-aware: a chunk never mixes two sections, and it remembers which
section it came from. That label is shown to the recruiter as the source of an
answer and is prepended to the text that gets embedded ("Experience: ...") so
the vector knows the context of a bare bullet point.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from parsing.resume_parser import HEADER_SECTION, Section

_SENTENCE_END_RE = re.compile(r"(?<=[.!?;])\s+")

_SECTION_LABELS = {
    HEADER_SECTION: "Contact",
    "summary": "Summary",
    "experience": "Experience",
    "education": "Education",
    "skills": "Skills",
    "projects": "Projects",
    "certifications": "Certifications",
}


@dataclass(frozen=True)
class Chunk:
    """A piece of the resume small enough to embed and cite."""

    index: int      # position in the document, used to restore reading order
    section: str    # canonical section key, e.g. "experience"
    label: str      # human label shown as a source, e.g. "Experience"
    text: str

    @property
    def embedding_text(self) -> str:
        """Text sent to the embedding model: section label + content."""
        return f"{self.label}: {self.text}"


def _split_long_line(line: str, max_chars: int) -> list[str]:
    """Break a line longer than ``max_chars`` at sentence, then word, boundaries."""
    pieces: list[str] = []
    current = ""
    for sentence in _SENTENCE_END_RE.split(line):
        for word in ([sentence] if len(sentence) <= max_chars else sentence.split(" ")):
            # A single "word" longer than the limit (rare: base64, long URL) is cut hard.
            while len(word) > max_chars:
                if current:
                    pieces.append(current)
                    current = ""
                pieces.append(word[:max_chars])
                word = word[max_chars:]
            candidate = f"{current} {word}".strip()
            if len(candidate) > max_chars and current:
                pieces.append(current)
                current = word
            else:
                current = candidate
    if current:
        pieces.append(current)
    return pieces


def _pack_lines(lines: list[str], max_chars: int, overlap: int) -> list[str]:
    """Greedily pack lines into chunks of at most ``max_chars`` characters.

    When a chunk is full, the next one starts with the trailing lines of the
    previous chunk (up to ``overlap`` characters) so a fact split across the
    boundary - a job title on one line, its dates on the next - stays together
    in at least one chunk.
    """
    chunks: list[str] = []
    current: list[str] = []
    size = 0
    for line in lines:
        added = len(line) + (1 if current else 0)
        if current and size + added > max_chars:
            chunks.append("\n".join(current))
            tail: list[str] = []
            tail_size = 0
            for previous in reversed(current):
                grown = tail_size + len(previous) + 1
                # Stop when the overlap budget is spent or the new line would not fit.
                if grown > overlap or grown + len(line) > max_chars:
                    break
                tail.insert(0, previous)
                tail_size = grown
            current, size = tail, sum(len(t) + 1 for t in tail)
            added = len(line) + (1 if current else 0)
        current.append(line)
        size += added
    if current:
        chunks.append("\n".join(current))
    return chunks


def chunk_sections(sections: list[Section], max_chars: int = 700, overlap: int = 100) -> list[Chunk]:
    """Chunk every section independently and number the chunks in order."""
    max_chars = max(50, max_chars)
    overlap = max(0, min(overlap, max_chars // 2))
    chunks: list[Chunk] = []
    for section in sections:
        lines: list[str] = []
        for line in section.text.split("\n"):
            line = line.strip()
            if not line:
                continue
            lines.extend([line] if len(line) <= max_chars else _split_long_line(line, max_chars))
        label = _SECTION_LABELS.get(section.name) or section.title or "Other"
        for text in _pack_lines(lines, max_chars, overlap):
            chunks.append(Chunk(index=len(chunks), section=section.name, label=label, text=text))
    return chunks
