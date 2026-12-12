"""HTML job descriptions -> clean plain text.

Provider descriptions are HTML written by thousands of different employers.
None of it may reach a browser as markup, so the API only ever serves the
plain text produced here: paragraphs and list bullets survive as line breaks
and "- ", every tag and attribute is dropped, and the content of script,
style and similar elements is discarded entirely.

Built on the standard library's tolerant ``HTMLParser`` (no new dependency);
it never raises on malformed markup.
"""
from __future__ import annotations

import re
from html.parser import HTMLParser

# Elements whose text is not content.
_SKIPPED = frozenset({"script", "style", "noscript", "template", "svg", "iframe", "head", "title", "object"})
# Elements that start and end a paragraph.
_BLOCKS = frozenset({
    "p", "div", "section", "article", "header", "footer", "aside", "main", "blockquote", "pre",
    "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "table", "tr", "dl", "dt", "dd", "hr", "figure",
})
_BULLET = "- "
_TAG_RE = re.compile(r"</?[a-zA-Z][^<>]*>")
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f\u200b\u200c\u200d\ufeff]")
_SPACES_RE = re.compile(r"[ \t\xa0]+")
_BLANK_LINES_RE = re.compile(r"\n{3,}")
_BULLET_GAP_RE = re.compile(r"^(- [^\n]*)\n\n(?=- )", re.MULTILINE)
# Feeds that escape their HTML twice need a second pass; more would be abuse.
_MAX_PASSES = 3


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._parts: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs) -> None:
        if tag in _SKIPPED:
            self._skip_depth += 1
        elif self._skip_depth:
            return
        elif tag == "br":
            self._parts.append("\n")
        elif tag == "li":
            self._parts.append(f"\n{_BULLET}")
        elif tag in _BLOCKS:
            self._parts.append("\n\n")
        elif tag in ("td", "th"):
            self._parts.append(" ")

    def handle_endtag(self, tag: str) -> None:
        if tag in _SKIPPED:
            self._skip_depth = max(0, self._skip_depth - 1)
        elif not self._skip_depth and (tag in _BLOCKS or tag == "li"):
            self._parts.append("\n" if tag == "li" else "\n\n")

    def handle_data(self, data: str) -> None:
        if not self._skip_depth:
            # Line breaks inside HTML text are just whitespace.
            self._parts.append(data.replace("\r", " ").replace("\n", " "))

    def text(self) -> str:
        return "".join(self._parts)


def _extract(html: str) -> str:
    parser = _TextExtractor()
    parser.feed(html)
    parser.close()
    return parser.text()


def _tidy(text: str) -> str:
    text = _CONTROL_RE.sub("", text)
    lines = [_SPACES_RE.sub(" ", line).strip() for line in text.split("\n")]
    merged: list[str] = []
    pending_bullet = False
    for line in lines:
        if line == _BULLET.strip():
            # <li><p>text</p></li>: the bullet's text arrives on a later line.
            pending_bullet = True
        elif pending_bullet:
            if line:
                merged.append(_BULLET + line)
                pending_bullet = False
        else:
            merged.append(line)
    text = _BLANK_LINES_RE.sub("\n\n", "\n".join(merged)).strip()
    # Items of one list stay together even when each was its own paragraph.
    return _BULLET_GAP_RE.sub(r"\1\n", text)


def html_to_text(html: object) -> str:
    """Plain text of an HTML fragment. Non-strings give ``""``."""
    if not isinstance(html, str) or not html.strip():
        return ""
    text = html
    for _ in range(_MAX_PASSES):
        text = _extract(text)
        if not _TAG_RE.search(text):
            break
    # Whatever still looks like a tag after the last pass is removed outright.
    return _tidy(_TAG_RE.sub("", text))


def excerpt(text: str, limit: int = 300) -> str:
    """The start of ``text`` on one line, at most ``limit`` characters."""
    flat = " ".join(text.replace(_BULLET, " ").split())
    if len(flat) <= limit:
        return flat
    return flat[:limit - 3].rsplit(" ", 1)[0].rstrip(" ,;:.") + "..."
