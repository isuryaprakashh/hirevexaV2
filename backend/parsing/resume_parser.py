"""Regex-based resume parser.

Turns cleaned resume text into structured fields without any AI call, so it is
fast, deterministic and works offline:

    name, emails, phones, links, sections, summary,
    years of experience, education degrees, skills

Every pattern is compiled once at import time. Each extractor is a small
function with its own rules explained next to it, because resume text is messy
and the "why" of each guard (for example: why a year range must not be read as
a phone number) is what keeps the parser maintainable.

Entry point: ``parse_resume(text) -> ParsedResume``.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date

from nlp.skill_extractor import get_skill_extractor
from parsing.text_cleaner import clean_text

# ---------------------------------------------------------------------------
# Emails
# ---------------------------------------------------------------------------
# local@domain.tld. The lookarounds stop a match from starting or ending in the
# middle of a longer token, and the TLD must be letters so a sentence-ending
# dot ("mail me at a@b.com.") is not swallowed.
EMAIL_RE = re.compile(
    r"(?<![\w.+-])"
    r"[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}"
    r"@"
    r"[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*"
    r"\.[A-Za-z]{2,24}"
    r"(?![\w-])"
)

# ---------------------------------------------------------------------------
# Links
# ---------------------------------------------------------------------------
_URL_BODY = r"[^\s<>()\[\]{}|,;\"']+"
# Explicit URLs: anything starting with a scheme or "www.".
_URL_RE = re.compile(rf"(?:https?://|www\.){_URL_BODY}", re.IGNORECASE)
# Well-known profile hosts are also accepted without a scheme, because resumes
# usually print "linkedin.com/in/jane" or "github.com/jane".
_PROFILE_URL_RE = re.compile(
    r"(?<![\w@./-])"
    r"(?:[a-z]{2,3}\.)?"
    r"(?:linkedin\.com|github\.com|gitlab\.com|bitbucket\.org|stackoverflow\.com|"
    r"kaggle\.com|medium\.com|behance\.net|dribbble\.com|leetcode\.com|hackerrank\.com)"
    rf"/{_URL_BODY}",
    re.IGNORECASE,
)
# A bare personal domain ("janedoe.dev") is only trusted inside the contact
# block at the top, and only for a short list of TLDs, otherwise technology
# names such as "ASP.NET" would be reported as websites.
_BARE_DOMAIN_RE = re.compile(
    r"(?<![\w@./-])"
    r"(?:[a-z0-9-]{3,}\.)+(?:com|dev|io|me|net|org|app|tech|co|in|xyz|ai|page)"
    r"(?:/[^\s<>()\[\]{}|,;\"']*)?"
    r"(?![\w@.-])",
    re.IGNORECASE,
)
_NOT_A_WEBSITE = frozenset({"asp.net", "ado.net", "vb.net", "node.js"})
_TRAILING_PUNCTUATION = ".,;:!?)'\""

# ---------------------------------------------------------------------------
# Phone numbers
# ---------------------------------------------------------------------------
# Built from explicit parts instead of "any run of digits and punctuation":
#   optional country code   +91 / 0044 (plus a one-digit trunk code: "+358 9 ...")
#   optional area code      (555) / (0)
#   digit groups joined by ONE space, dot or hyphen, or one solid run
#   optional extension      ext. 12 / x12
# A single separator character is what keeps "2019 - 2021" (space-hyphen-space)
# from being read as one number, and tabs/newlines never join groups.
_PHONE_RE = re.compile(
    r"(?<![\w+.])"
    r"(?P<prefix>(?:\+|00)\d{1,3}[ .\-]?(?:\d[ .\-])?)?"
    r"(?:\(\d{1,5}\)[ .\-]?)?"
    r"(?:\d{2,5}(?:[ .\-]\d{2,8}){1,4}|\d{7,12})"
    r"(?P<ext>[ ]?(?:ext\.?|x)[ ]?\d{1,5})?"
    r"(?!\w)",
    re.IGNORECASE,
)
_YEAR = r"(?:19|20)\d{2}"
# Guards applied to phone candidates.
_ONLY_YEARS_RE = re.compile(rf"^{_YEAR}(?:[ .\-]{_YEAR})+$")
_ISO_DATE_RE = re.compile(rf"{_YEAR}[.\-](?:0[1-9]|1[0-2])[.\-](?:0[1-9]|[12]\d|3[01])")
_PHONE_MIN_DIGITS_LOCAL = 10   # without a country code ("94105-1234" has 9)
_PHONE_MIN_DIGITS_INTL = 8     # with "+" / "00" (small countries)
_PHONE_MAX_DIGITS = 15         # E.164 limit

# ---------------------------------------------------------------------------
# Sections
# ---------------------------------------------------------------------------
HEADER_SECTION = "header"   # everything above the first recognised heading
OTHER_SECTION = "other"     # recognised headings we do not track separately

_SECTION_SYNONYMS: dict[str, tuple[str, ...]] = {
    "summary": (
        "summary", "professional summary", "career summary", "executive summary",
        "summary of qualifications", "profile", "professional profile", "about",
        "about me", "objective", "career objective", "overview",
    ),
    "experience": (
        "experience", "work experience", "professional experience", "employment",
        "employment history", "work history", "career history", "relevant experience",
        "industry experience", "internships", "internship experience", "internship",
    ),
    "education": (
        "education", "academic background", "academics", "academic qualifications",
        "educational qualifications", "education and training", "qualifications",
        "educational background", "academic details",
    ),
    "skills": (
        "skills", "technical skills", "key skills", "core skills", "core competencies",
        "competencies", "skills and expertise", "areas of expertise", "expertise",
        "technologies", "tech stack", "technical proficiencies", "tools and technologies",
        "skills and tools", "skills summary", "technical expertise",
    ),
    "projects": (
        "projects", "personal projects", "academic projects", "key projects",
        "selected projects", "side projects", "notable projects", "open source",
        "open source contributions",
    ),
    "certifications": (
        "certifications", "certificates", "certification", "licenses and certifications",
        "certifications and training", "courses", "training", "professional certifications",
    ),
    OTHER_SECTION: (
        "awards", "achievements", "honors", "honors and awards", "awards and achievements",
        "publications", "languages", "interests", "hobbies", "hobbies and interests",
        "references", "volunteer experience", "volunteering", "extracurricular activities",
        "activities", "leadership", "personal details", "personal information",
        "declaration", "additional information", "contact", "contact information",
    ),
}
_HEADING_TO_SECTION = {
    synonym: section for section, synonyms in _SECTION_SYNONYMS.items() for synonym in synonyms
}
# Decoration removed before a line is compared with the synonym table:
# markdown hashes, bullets, numbering ("1."), surrounding asterisks/underscores.
_HEADING_DECORATION_RE = re.compile(r"^[\s#*_\-=>|]*(?:\d{1,2}[.)]\s*)?|[\s#*_\-=|:]*$")
# "Skills: Python, Java" - a heading and its content on one line.
_INLINE_HEADING_RE = re.compile(r"^\s*([A-Za-z][A-Za-z &/]{2,38}?)\s*:\s+(\S.*)$")
_MAX_HEADING_CHARS = 40

# ---------------------------------------------------------------------------
# Name
# ---------------------------------------------------------------------------
# One name token: letters (any script) with inner apostrophes/hyphens/dots,
# e.g. "O'Brien", "Jean-Luc", "J.", "Garcia".
_NAME_TOKEN_RE = re.compile(r"^[^\W\d_](?:[^\W\d_]|['.\-])*$")
_NAME_PREFIX_RE = re.compile(r"^\s*(?:name|candidate(?: name)?)\s*[:\-]\s*", re.IGNORECASE)
# Words that show a short top line is a title or label rather than a person.
_NOT_NAME_WORDS = frozenset("""
resume cv curriculum vitae profile contact email phone mobile address page
engineer developer manager analyst designer consultant scientist architect intern
student specialist lead senior junior software data product project full stack
frontend backend devops officer executive director administrator programmer
""".split())
_NAME_SCAN_LINES = 8

# ---------------------------------------------------------------------------
# Experience
# ---------------------------------------------------------------------------
# "5+ years of experience", "7 yrs of professional experience",
# "experience: 4 years", "over 6 years experience".
_STATED_YEARS_RES = (
    re.compile(
        r"(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\.?(?:\s+of)?(?:\s+[A-Za-z\-]+){0,3}?\s+experience",
        re.IGNORECASE,
    ),
    re.compile(
        r"experience\s*(?:of|:|-)?\s*(?:over|more than|around|about)?\s*(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\b",
        re.IGNORECASE,
    ),
)
_MAX_PLAUSIBLE_YEARS = 50.0

_MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}
_MONTH_NAME = (
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|"
    r"sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
)


def _date_pattern(tag: str) -> str:
    """Pattern for one date endpoint; ``tag`` keeps group names unique.

    Accepted shapes: "Jan 2019", "January, 2019", "Sept. 2019", "Jan '19",
    "03/2019" and a bare "2019". ISO-style "2019-03" is deliberately not
    accepted: it cannot be told apart from the year range "2019-03".
    """
    return (
        rf"(?:(?P<{tag}mon>{_MONTH_NAME})\.?,?[ ]?(?:(?P<{tag}year>{_YEAR})|'(?P<{tag}yy>\d{{2}}))"
        rf"|(?P<{tag}num>0?[1-9]|1[0-2])/(?P<{tag}numyear>{_YEAR})"
        rf"|(?P<{tag}only>{_YEAR}))"
    )


# start - end, where the end may be an open-ended word. The dash class covers
# hyphen, en dash and em dash so the parser also works on text that skipped
# clean_text(). Lookarounds keep "12019", "2019-20214" and digit groups of a
# longer hyphenated number ("555-2019-2021") from matching.
_DATE_RANGE_RE = re.compile(
    rf"(?<![\w/\-])(?:{_date_pattern('s_')})\s*(?:-|\u2013|\u2014|to|until|till|through)\s*"
    rf"(?:{_date_pattern('e_')}|(?P<open>present|current|currently|now|today|ongoing|till date|to date))"
    rf"(?![\w/]|-\d)",
    re.IGNORECASE,
)
_EARLIEST_CAREER_YEAR = 1960

# ---------------------------------------------------------------------------
# Education
# ---------------------------------------------------------------------------
# (level, pattern). Ordered from highest to lowest so the first hit on a line
# wins. These spellings are unambiguous and are searched in the whole resume.
_DEGREE_RES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("doctorate", re.compile(r"\b(?:ph\.?\s?d\.?|d\.?phil\.?|doctorate|doctor of [a-z]+)(?![a-z])", re.IGNORECASE)),
    ("master", re.compile(
        r"\b(?:master(?:'s|s)?(?: degree)?(?: of| in) [a-z]+|master'?s degree|m\.?\s?tech\.?|m\.?sc\.?|m\.?b\.?a\.?|"
        r"m\.?c\.?a\.?|m\.?eng\.?|m\.?phil\.?|m\.s\.|m\.e\.|m\.a\.|post[- ]?graduate (?:diploma|degree))(?![a-z])",
        re.IGNORECASE)),
    ("bachelor", re.compile(
        r"\b(?:bachelor(?:'s|s)?(?: degree)?(?: of| in) [a-z]+|bachelor'?s degree|b\.?\s?tech\.?|b\.?sc\.?|b\.?c\.?a\.?|"
        r"b\.?b\.?a\.?|b\.?eng\.?|b\.?com\.?|b\.s\.|b\.e\.|b\.a\.|ll\.?b\.?)(?![a-z])",
        re.IGNORECASE)),
    ("associate", re.compile(r"\b(?:associate(?:'s)? (?:degree|of [a-z]+)|a\.a\.s\.|a\.s\.)(?![a-z])", re.IGNORECASE)),
    ("diploma", re.compile(r"\b(?:diploma|polytechnic)\b", re.IGNORECASE)),
    ("school", re.compile(
        r"\b(?:high school|higher secondary|senior secondary|secondary school|hsc|ssc|ssl?c|"
        r"12th|10th|class (?:xii|x|12|10)|intermediate)\b",
        re.IGNORECASE)),
)
# Bare upper-case abbreviations ("BS", "MS", "BE", "BA", "ME", "MA") are also
# common words or initials, so they only count inside the education section.
_SHORT_DEGREE_RES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("master", re.compile(r"(?<![\w.])(?:MS|ME|MA|MTech|MSc|MBA|MCA)(?![\w.])")),
    ("bachelor", re.compile(r"(?<![\w.])(?:BS|BE|BA|BTech|BSc|BCA|BBA)(?![\w.])")),
)
_MAX_EDUCATION_LINE_CHARS = 160

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
_MAX_SUMMARY_CHARS = 400
_MIN_PROSE_CHARS = 50
_MIN_PROSE_WORDS = 8


# ---------------------------------------------------------------------------
# Result types
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class Section:
    """One detected block of the resume, in document order."""

    name: str    # canonical key: header, summary, experience, education, ...
    title: str   # the heading as written ("Work History"); "" for the header
    text: str


@dataclass(frozen=True)
class ParsedResume:
    """Structured view of a resume. ``to_dict`` is the JSON-safe API shape."""

    text: str
    name: str = ""
    emails: list[str] = field(default_factory=list)
    phones: list[str] = field(default_factory=list)
    links: dict[str, object] = field(default_factory=dict)
    summary: str = ""
    sections: list[Section] = field(default_factory=list)
    years_experience: float | None = None
    years_experience_source: str | None = None   # "stated" | "date_ranges"
    education: list[dict[str, str]] = field(default_factory=list)
    skills: list[str] = field(default_factory=list)

    @property
    def email(self) -> str:
        return self.emails[0] if self.emails else ""

    @property
    def phone(self) -> str:
        return self.phones[0] if self.phones else ""

    def to_dict(self) -> dict[str, object]:
        """API shape. name/email/phone/summary are the original contract."""
        return {
            "name": self.name,
            "email": self.email,
            "phone": self.phone,
            "summary": self.summary,
            "emails": self.emails,
            "phones": self.phones,
            "links": self.links,
            "years_experience": self.years_experience,
            "years_experience_source": self.years_experience_source,
            "education": self.education,
            "skills": self.skills,
            "sections": [s.name for s in self.sections if s.name != HEADER_SECTION],
        }


# ---------------------------------------------------------------------------
# Extractors
# ---------------------------------------------------------------------------
def extract_emails(text: str) -> list[str]:
    """All distinct email addresses, lower-cased, in order of appearance."""
    seen: dict[str, None] = {}
    for match in EMAIL_RE.finditer(text):
        seen.setdefault(match.group(0).lower())
    return list(seen)


def is_valid_email(value: str) -> bool:
    """True when ``value`` is exactly one well-formed address."""
    return bool(EMAIL_RE.fullmatch(value or ""))


def _blank_out(text: str, *patterns: re.Pattern[str]) -> str:
    """Replace matches with spaces so later patterns cannot match inside them."""
    for pattern in patterns:
        text = pattern.sub(lambda m: " " * len(m.group(0)), text)
    return text


def extract_phones(text: str) -> list[str]:
    """All distinct phone numbers as written, in order of appearance.

    Emails and URLs are blanked first: profile URLs often end in long digit
    runs. Each candidate must then pass the digit-count and date guards.
    """
    searchable = _blank_out(text, EMAIL_RE, _URL_RE, _PROFILE_URL_RE)
    phones: dict[str, str] = {}
    for match in _PHONE_RE.finditer(searchable):
        candidate = match.group(0).strip()
        number = candidate[: len(candidate) - len(match.group("ext") or "")].strip()
        digits = re.sub(r"\D", "", number)
        minimum = _PHONE_MIN_DIGITS_INTL if match.group("prefix") else _PHONE_MIN_DIGITS_LOCAL
        if not minimum <= len(digits) <= _PHONE_MAX_DIGITS:
            continue
        if _ONLY_YEARS_RE.match(number) or _ISO_DATE_RE.search(number):
            continue   # "2018-2021 2022" or "2019-01-15 2020"
        phones.setdefault(digits, candidate)
    return list(phones.values())


def _normalise_url(raw: str) -> str:
    url = raw.rstrip(_TRAILING_PUNCTUATION)
    if not re.match(r"https?://", url, re.IGNORECASE):
        url = "https://" + url
    return url


def extract_links(text: str, header_text: str = "") -> dict[str, object]:
    """Classify URLs into linkedin / github / portfolio / other.

    ``header_text`` is the contact block at the top of the resume. Bare
    domains are only read from it, and only a link printed there can be the
    portfolio: a URL further down is usually an employer or a project.
    """
    without_emails = _blank_out(text, EMAIL_RE)
    found: list[tuple[int, str]] = []
    for pattern in (_URL_RE, _PROFILE_URL_RE):
        found.extend((m.start(), _normalise_url(m.group(0))) for m in pattern.finditer(without_emails))
    header_clean = _blank_out(header_text, EMAIL_RE, _URL_RE, _PROFILE_URL_RE)
    for match in _BARE_DOMAIN_RE.finditer(header_clean):
        if match.group(0).lower() not in _NOT_A_WEBSITE:
            # Header offsets equal document offsets: the header comes first.
            found.append((match.start(), _normalise_url(match.group(0))))

    urls: dict[str, str] = {}
    header_keys: set[str] = set()
    for start, url in sorted(found):
        # "https://www.x.com/a" and "www.x.com/a" are the same link.
        key = re.sub(r"^https?://(?:www\.)?", "", url.lower()).rstrip("/")
        urls.setdefault(key, url)
        if start < len(header_text):
            header_keys.add(key)

    links: dict[str, object] = {"linkedin": None, "github": None, "portfolio": None, "other": []}
    for key, url in urls.items():
        host = key.split("/", 1)[0]
        if host.endswith("linkedin.com") and links["linkedin"] is None:
            links["linkedin"] = url
        elif host == "github.com" and links["github"] is None:
            links["github"] = url
        elif links["portfolio"] is None and key in header_keys and not _is_profile_host(host):
            links["portfolio"] = url
        else:
            links["other"].append(url)   # type: ignore[union-attr]
    return links


def _is_profile_host(host: str) -> bool:
    return bool(_PROFILE_URL_RE.match(host + "/x"))


def _heading_section(line: str) -> str | None:
    """Canonical section for a line that is a heading, else ``None``."""
    if len(line) > _MAX_HEADING_CHARS:
        return None
    label = _HEADING_DECORATION_RE.sub("", line).lower()
    label = re.sub(r"\s*(?:&|/)\s*", " and ", label)
    label = re.sub(r"\s+", " ", label).strip()
    return _HEADING_TO_SECTION.get(label)


def split_sections(text: str) -> list[Section]:
    """Split the resume into ordered sections using heading synonyms.

    A heading is a short line that, once decoration is stripped, equals a known
    synonym ("WORK HISTORY", "## Skills", "Education:"). "Skills: Python, SQL"
    on one line also opens a section. Text above the first heading becomes the
    ``header`` section (name and contact details).
    """
    sections: list[Section] = []
    name, title, lines = HEADER_SECTION, "", []

    def close() -> None:
        body = "\n".join(lines).strip()
        if body or name != HEADER_SECTION:
            sections.append(Section(name=name, title=title, text=body))

    for line in text.split("\n"):
        section = _heading_section(line)
        inline_content = None
        if section is None:
            inline = _INLINE_HEADING_RE.match(line)
            if inline and (section := _heading_section(inline.group(1))):
                inline_content = inline.group(2)
        if section is None:
            lines.append(line)
            continue
        close()
        name, title = section, _HEADING_DECORATION_RE.sub("", line.split(":")[0]).strip()
        lines = [inline_content] if inline_content else []
    close()
    return [s for s in sections if s.text]


def extract_name(header_text: str) -> str:
    """The candidate's name: the first plausible line of the contact block.

    A line qualifies when it is 2-5 alphabetic tokens with no digits, "@" or
    URL, and none of the tokens is a title/label word ("Resume", "Engineer").
    Trailing taglines are cut first ("Jane Doe | Data Engineer" -> "Jane Doe").
    ALL-CAPS names are converted to title case.
    """
    for raw_line in [l for l in header_text.split("\n") if l.strip()][:_NAME_SCAN_LINES]:
        line = _NAME_PREFIX_RE.sub("", raw_line.lstrip(" \t-*#>"))
        line = re.split(r"\s*(?:\||,|\s-\s|\u2022|\t)\s*", line.strip(), maxsplit=1)[0].strip()
        if not line or "@" in line or re.search(r"\d|https?:|www\.", line, re.IGNORECASE):
            continue
        tokens = line.split()
        if not 2 <= len(tokens) <= 5:
            continue
        if not all(_NAME_TOKEN_RE.match(token) for token in tokens):
            continue
        if any(token.lower().strip(".") in _NOT_NAME_WORDS for token in tokens):
            continue
        if _heading_section(line):
            continue
        return line.title() if line.isupper() else line
    return ""


def _month_index(year: int, month: int) -> int:
    return year * 12 + (month - 1)


def _endpoint(match: re.Match[str], tag: str, *, is_end: bool) -> int | None:
    """Convert one side of a date range to a month index.

    For an end date the returned index is EXCLUSIVE: "Mar 2021" as an end means
    March is included, so the index is April. A bare year carries no month, so
    it is read as January for both ends - "2018 - 2021" counts as exactly three
    years, the conservative reading.
    """
    groups = match.groupdict()
    if groups.get(f"{tag}mon"):
        month = _MONTHS[groups[f"{tag}mon"][:3].lower()]
        year = int(groups[f"{tag}year"]) if groups.get(f"{tag}year") else _expand_year(groups[f"{tag}yy"])
        return _month_index(year, month) + (1 if is_end else 0)
    if groups.get(f"{tag}num"):
        return _month_index(int(groups[f"{tag}numyear"]), int(groups[f"{tag}num"])) + (1 if is_end else 0)
    if groups.get(f"{tag}only"):
        return _month_index(int(groups[f"{tag}only"]), 1)
    return None


def _expand_year(two_digits: str) -> int:
    """'19 -> 2019, '98 -> 1998 (pivot: anything above next year is 19xx)."""
    year = 2000 + int(two_digits)
    return year if year <= date.today().year + 1 else year - 100


def extract_date_ranges(text: str, today: date | None = None) -> list[tuple[int, int]]:
    """Employment-style date ranges as ``(start, end_exclusive)`` month indexes.

    Ranges that start in the future, end before they start or start
    implausibly early are dropped; open-ended and future ends are clamped to
    the current month.
    """
    today = today or date.today()
    now_exclusive = _month_index(today.year, today.month) + 1
    ranges: list[tuple[int, int]] = []
    for match in _DATE_RANGE_RE.finditer(text):
        start = _endpoint(match, "s_", is_end=False)
        end = now_exclusive if match.group("open") else _endpoint(match, "e_", is_end=True)
        if start is None or end is None:
            continue
        end = min(end, now_exclusive)
        if start >= end or start < _month_index(_EARLIEST_CAREER_YEAR, 1):
            continue
        ranges.append((start, end))
    return ranges


def months_covered(ranges: list[tuple[int, int]]) -> int:
    """Total months covered by the union of ranges (overlaps counted once)."""
    total, current_end = 0, None
    for start, end in sorted(ranges):
        if current_end is None or start > current_end:
            total += end - start
            current_end = end
        elif end > current_end:
            total += end - current_end
            current_end = end
    return total


def extract_stated_years(text: str) -> float | None:
    """Largest explicit claim such as "5+ years of experience", if any."""
    values = [
        float(match.group(1))
        for pattern in _STATED_YEARS_RES
        for match in pattern.finditer(text)
    ]
    values = [v for v in values if 0 < v <= _MAX_PLAUSIBLE_YEARS]
    return max(values) if values else None


def extract_years_experience(
    text: str, sections: list[Section], today: date | None = None
) -> tuple[float | None, str | None]:
    """Years of experience and where the number came from.

    Two independent signals are combined:

    * stated   - what the candidate wrote ("5+ years of experience");
    * computed - the union of date ranges in the experience section. When no
      experience heading was found, every section except education, projects
      and certifications is used, so degree dates are not counted as work.

    The larger of the two is returned, because a stated figure is often about
    one technology ("3 years of Python") while the dated history covers the
    whole career, and an incomplete history should not shrink an explicit claim.
    """
    stated = extract_stated_years(text)

    experience_text = "\n".join(s.text for s in sections if s.name == "experience")
    if not experience_text:
        skipped = {"education", "projects", "certifications"}
        experience_text = "\n".join(s.text for s in sections if s.name not in skipped)
    months = months_covered(extract_date_ranges(experience_text, today))
    computed = round(months / 12, 1) if months else None
    if computed is not None and computed > _MAX_PLAUSIBLE_YEARS:
        computed = None

    if stated is None and computed is None:
        return None, None
    if computed is None or (stated is not None and stated >= computed):
        return stated, "stated"
    return computed, "date_ranges"


def extract_education(text: str, sections: list[Section]) -> list[dict[str, str]]:
    """Degrees found, as ``{"level", "text"}`` (the line that mentions it).

    Lines of the education section are checked first with every pattern; the
    rest of the resume is checked with the unambiguous patterns only.
    """
    education_text = "\n".join(s.text for s in sections if s.name == "education")
    results: dict[str, dict[str, str]] = {}

    def scan(block: str, patterns: tuple[tuple[str, re.Pattern[str]], ...]) -> None:
        for line in block.split("\n"):
            line = line.strip(" -\t")
            for level, pattern in patterns:
                if line and pattern.search(line):
                    results.setdefault(line.lower(), {
                        "level": level,
                        "text": line[:_MAX_EDUCATION_LINE_CHARS],
                    })
                    break

    scan(education_text, _DEGREE_RES + _SHORT_DEGREE_RES)
    if not results:
        scan(text, _DEGREE_RES[:3])   # doctorate / master / bachelor only
    return list(results.values())


def _truncate(text: str, limit: int) -> str:
    """Shorten at a word boundary and mark the cut with an ellipsis."""
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(",;:- ") + "..."


def extract_summary(text: str, sections: list[Section]) -> str:
    """The summary/objective section, or else the first line of real prose."""
    for section in sections:
        if section.name == "summary":
            return _truncate(section.text, _MAX_SUMMARY_CHARS)
    for line in text.split("\n"):
        line = line.strip(" -\t")
        if (
            len(line) >= _MIN_PROSE_CHARS
            and len(line.split()) >= _MIN_PROSE_WORDS
            and not EMAIL_RE.search(line)
            and not _URL_RE.search(line)
        ):
            return _truncate(line, _MAX_SUMMARY_CHARS)
    return ""


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
def parse_resume(text: str | None, today: date | None = None) -> ParsedResume:
    """Parse raw or cleaned resume text into a ``ParsedResume``.

    ``today`` only exists so tests can pin "Present" to a fixed date.
    """
    cleaned = clean_text(text)
    if not cleaned:
        return ParsedResume(text="")

    sections = split_sections(cleaned)
    header = next((s.text for s in sections if s.name == HEADER_SECTION), "")
    years, years_source = extract_years_experience(cleaned, sections, today)
    return ParsedResume(
        text=cleaned,
        name=extract_name(header or cleaned),
        emails=extract_emails(cleaned),
        phones=extract_phones(cleaned),
        links=extract_links(cleaned, header),
        summary=extract_summary(cleaned, sections),
        sections=sections,
        years_experience=years,
        years_experience_source=years_source,
        education=extract_education(cleaned, sections),
        skills=get_skill_extractor().extract(cleaned),
    )
