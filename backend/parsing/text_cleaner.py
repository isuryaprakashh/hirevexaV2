"""Normalise raw text extracted from PDF / DOCX / TXT resumes.

Text extractors leave behind artefacts that confuse every later step (regex
parsing, chunking, embeddings): ligature glyphs, odd bullet characters, words
hyphenated across line breaks, zero-width characters, page footers and ragged
whitespace. ``clean_text`` removes those while keeping the line structure,
because section detection depends on headers sitting on their own lines.
"""
from __future__ import annotations

import re
import unicodedata

# Characters that carry no visible content: zero-width space/joiners, BOM,
# word joiner and the soft hyphen PDF generators sprinkle into long words.
_INVISIBLE_RE = re.compile(r"[\u200b\u200c\u200d\u2060\ufeff\u00ad]")

# PDF fonts without a unicode map come out as "(cid:123)".
_CID_RE = re.compile(r"\(cid:\d+\)")

# ASCII control characters except tab (\x09) and newline (\x0a).
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")

# Typographic punctuation mapped to plain ASCII so later regexes only need to
# know one spelling of a dash or a quote.
_PUNCTUATION = str.maketrans({
    "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "-",
    "\u2015": "-", "\u2212": "-",
    "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u2032": "'",
    "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u2033": '"',
    "\u2026": "...",
})

# Bullet glyphs (including the private-use ones Word/Wingdings export) at the
# start of a line become a uniform "- ".
_BULLET_CHARS = "\u2022\u2023\u25e6\u2043\u2219\u25aa\u25ab\u25cf\u25cb\u25a0\u25a1\u27a2\u2794\u2192\u00b7\u2713\u2714\uf0b7\uf0a7\uf0d8\uf076"
# A leading "*" or a lone "o" (Word's hollow bullet) only counts when followed
# by a space, so "**bold**" and ordinary words are untouched.
_LINE_BULLET_RE = re.compile(
    rf"^[ \t]*(?:[{_BULLET_CHARS}]|\*(?=[ \t])|o(?=[ \t]+[A-Z]))[ \t]*", re.MULTILINE
)
# The same glyphs used mid-line are separators ("Python \u2022 Java \u2022 Go").
_INLINE_BULLET_RE = re.compile(rf"[ \t]*[{_BULLET_CHARS}][ \t]*")

# "develop-\nment" -> "development". Only joined when both sides are lowercase
# letters, so "2019-\n2021" and "Full-\nStack" are left alone.
_HYPHEN_BREAK_RE = re.compile(r"(?<=[a-z])-[ \t]*\n[ \t]*(?=[a-z])")

# Page furniture: "Page 2 of 3", "2 / 3", "- 2 -" alone on a line.
_PAGE_MARKER_RE = re.compile(
    r"^[ \t]*(?:page[ \t]+\d+(?:[ \t]*(?:of|/)[ \t]*\d+)?|\d+[ \t]*/[ \t]*\d+|-[ \t]*\d+[ \t]*-)[ \t]*$",
    re.IGNORECASE | re.MULTILINE,
)

# "S K I L L S" / "W O R K   E X P E R I E N C E" letter-spaced headers.
_SPACED_LETTERS_RE = re.compile(r"^[ \t]*((?:[A-Za-z][ \t]{1,4}){3,}[A-Za-z])[ \t]*$", re.MULTILINE)
_WORD_GAP_RE = re.compile(r"[ \t]{2,}")

_HORIZONTAL_SPACE_RE = re.compile(r"[ \t\u00a0\u2000-\u200a\u202f\u205f\u3000]+")
_SPACE_AROUND_NEWLINE_RE = re.compile(r"[ \t]*\n[ \t]*")
_BLANK_LINES_RE = re.compile(r"\n{3,}")
# Decorative rules such as "______" or "======".
_RULE_LINE_RE = re.compile(r"^[ \t]*[-_=~*#]{4,}[ \t]*$", re.MULTILINE)


def _join_spaced_letters(match: re.Match[str]) -> str:
    """Collapse "W O R K   H I S T O R Y" to "WORK HISTORY" (wide gaps = word breaks)."""
    words = _WORD_GAP_RE.split(match.group(1))
    return " ".join(word.replace(" ", "").replace("\t", "") for word in words)


def clean_text(text: str | None) -> str:
    """Return ``text`` with extraction artefacts removed and whitespace tidied.

    The function is idempotent: cleaning already-clean text returns it
    unchanged, which matters because the frontend sends the cleaned resume text
    back with every chat message and we look it up by content hash.
    """
    if not text:
        return ""

    # NFKC folds ligatures (U+FB01 "fi" -> "fi"), full-width forms and
    # non-breaking spaces into their plain equivalents.
    text = unicodedata.normalize("NFKC", text)
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\f", "\n")
    text = _INVISIBLE_RE.sub("", text)
    text = _CID_RE.sub(" ", text)
    text = _CONTROL_RE.sub(" ", text)
    text = text.translate(_PUNCTUATION)

    text = _HYPHEN_BREAK_RE.sub("", text)
    text = _PAGE_MARKER_RE.sub("", text)
    text = _RULE_LINE_RE.sub("", text)
    text = _SPACED_LETTERS_RE.sub(_join_spaced_letters, text)

    text = _LINE_BULLET_RE.sub("- ", text)
    text = _INLINE_BULLET_RE.sub(" | ", text)

    text = _HORIZONTAL_SPACE_RE.sub(" ", text)
    text = _SPACE_AROUND_NEWLINE_RE.sub("\n", text)
    text = _BLANK_LINES_RE.sub("\n\n", text)
    return text.strip()
