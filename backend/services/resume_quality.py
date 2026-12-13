"""Resume quality: how good a resume is on its own, independent of any job.

Rule-based on purpose. It must answer when no language model is reachable,
give the same result for the same file every time, and be able to say *why* a
check lost points, quoting the lines it means. Each heuristic is simple and
stated below; none pretends to more precision than it has.

Seven checks, fixed order and weights (``CHECKS``), each scored 0-100:

* contact  - email 50, phone 30, a LinkedIn/GitHub/portfolio link 20.
* sections - summary, experience (or projects), education and skills, 25 each.
* impact   - share of achievement bullets that contain a number other than a
             year; 60 % or more earns full marks.
* verbs    - share of bullets that open with an action verb; 80 % or more
             earns full marks.
* length   - 300-900 words is full marks; shorter or longer loses points.
* skills   - recognised taxonomy skills, 8 or more for full marks; a Skills
             section guarantees at least 50.
* clarity  - 100 minus penalties: bullets over 30 words (10 each, at most 40),
             first-person words (5 each, at most 30), stock buzzwords (10 each,
             at most 30).

"Bullets" are the list items of the experience, projects and other narrative
sections. A resume written in paragraphs is judged on the sentences of its
experience and projects sections instead.

The overall score is the weighted mean of the checks. Suggestions are ordered
by the weighted points their check lost, at most ``MAX_SUGGESTIONS``.
"""
from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass, field

from parsing.resume_parser import HEADER_SECTION, ParsedResume, parse_resume
from services.scoring import round_half_up

# (id, label, weight); the weights add up to 100.
CHECKS: tuple[tuple[str, str, int], ...] = (
    ("contact", "Contact details", 10),
    ("sections", "Structure", 15),
    ("impact", "Measurable results", 25),
    ("verbs", "Action verbs", 15),
    ("length", "Length", 10),
    ("skills", "Skills", 15),
    ("clarity", "Clarity", 10),
)
PASS_AT = 80
WARN_AT = 50
# Upper bounds (exclusive) of each grade; anything higher is "Strong".
GRADES: tuple[tuple[int, str], ...] = ((50, "Needs work"), (70, "Fair"), (85, "Good"))
TOP_GRADE = "Strong"
MAX_SUGGESTIONS = 6
MAX_EXAMPLES = 3
_MAX_EXAMPLE_CHARS = 160

# Contact
_CONTACT_POINTS = {"email": 50, "phone": 30, "profile link": 20}
# Structure
_KEY_SECTIONS = ("summary", "experience", "education", "skills")
_SECTION_POINTS = 25
# Impact and verbs
_IMPACT_TARGET = 0.6
_VERB_TARGET = 0.8
_BULLET_SECTIONS = frozenset({"experience", "projects", "summary", "other"})
_PROSE_SECTIONS = frozenset({"experience", "projects"})
_MIN_STATEMENT_WORDS = 4
_MIN_PROSE_SENTENCE_WORDS = 6
# Length
_IDEAL_WORDS = (300, 900)
# Skills
_SKILLS_FOR_FULL_MARKS = 8
_SKILLS_SECTION_FLOOR = 50
# Clarity
_LONG_BULLET_WORDS = 30
_LONG_BULLET_PENALTY, _LONG_BULLET_MAX = 10, 40
_FIRST_PERSON_PENALTY, _FIRST_PERSON_MAX = 5, 30
_BUZZWORD_PENALTY, _BUZZWORD_MAX = 10, 30

_BULLET_RE = re.compile(r"^\s*(?:-|\d{1,2}[.)])\s+(\S.*)$")
_BULLET_MARK_RE = re.compile(r"^\s*(?:-|\d{1,2}[.)])\s+")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")
# An email address or a URL counts as one word.
_WORD_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9'+#./&@:-]*")
_YEAR_RE = re.compile(r"\b(?:19|20)\d{2}\b")
_DIGIT_RE = re.compile(r"\d")
_NUMBER_WORD_RE = re.compile(
    r"\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|"
    r"fifty|hundreds?|thousands?|millions?|billions?|dozens?|doubled|tripled|halved)\b",
    re.IGNORECASE,
)
_FIRST_PERSON_CASED_RE = re.compile(r"\bI\b|\b(?:[Mm]y|[Mm]e|[Mm]yself)\b")
_BUZZWORDS = (
    "team player", "hard-working", "hardworking", "detail-oriented", "detail oriented",
    "results-driven", "results driven", "self-starter", "self starter", "go-getter",
    "think outside the box", "synergy", "proven track record", "fast learner", "quick learner",
    "highly motivated", "excellent communication skills", "passionate about",
)
_WEAK_OPENERS = (
    "responsible for", "worked on", "worked with", "helped", "assisted", "involved in",
    "participated in", "tasked with", "duties included", "in charge of", "handled", "was ", "were ",
)

# Past-tense action verbs. Present-tense and third-person forms ("build",
# "leads", "creates") are recognised from these by ``is_action_verb``.
_ACTION_VERBS = frozenset("""
achieved accelerated adapted administered advised analyzed analysed architected arranged assembled
assessed audited authored automated balanced boosted built calculated championed coached collaborated
completed composed conceived conducted configured consolidated constructed consulted contributed
converted coordinated created cut debugged decreased defined delivered deployed designed developed
devised diagnosed directed discovered documented doubled drafted drove earned edited eliminated
enabled engineered enhanced established evaluated executed expanded facilitated forecasted formulated
founded generated grew guided halved headed identified implemented improved increased influenced
initiated innovated inspected installed instituted integrated introduced invented investigated
launched led leveraged maintained managed mentored merged migrated minimized minimised modeled modelled
modernized monitored motivated negotiated operated optimized optimised orchestrated organized organised
oversaw owned partnered performed piloted pioneered planned presented prioritized produced programmed
promoted proposed prototyped published raised rebuilt recruited redesigned reduced refactored refined
released reorganized replaced researched resolved restructured revamped reviewed revised saved scaled
scheduled secured shipped simplified sold solved spearheaded standardized streamlined strengthened
structured supervised supported surpassed taught tested trained transformed translated tripled
troubleshot unified upgraded validated won wrote
""".split())
_IRREGULAR_PRESENT = frozenset("""
build lead drive grow write oversee teach win sell run cut rebuild troubleshoot
""".split())


def is_action_verb(word: str) -> bool:
    """Is ``word`` (any case, any common tense) one of the action verbs?"""
    word = word.lower().strip(".,;:()'\"")
    if not word:
        return False
    stems = [word, word[:-1]] if word.endswith("s") and len(word) > 3 else [word]
    for stem in stems:
        if stem in _ACTION_VERBS or stem in _IRREGULAR_PRESENT:
            return True
        forms = [stem + "d", stem + "ed", stem + stem[-1] + "ed"]
        if stem.endswith("y"):
            forms.append(stem[:-1] + "ied")
        if any(form in _ACTION_VERBS for form in forms):
            return True
    return False


# --------------------------------------------------------------- the document
@dataclass(frozen=True)
class _Document:
    """What every check reads, derived once from the parsed resume."""

    parsed: ParsedResume
    words: int
    statements: list[str]          # achievement bullets, or experience sentences
    from_bullets: bool             # False when the statements are prose sentences
    section_names: frozenset[str] = field(default_factory=frozenset)


def _word_count(text: str) -> int:
    return len(_WORD_RE.findall(text))


def _bullets(text: str) -> list[str]:
    found = []
    for line in text.split("\n"):
        match = _BULLET_RE.match(line)
        if match and _word_count(match.group(1)) >= _MIN_STATEMENT_WORDS:
            found.append(match.group(1).strip())
    return found


def _prose_sentences(text: str) -> list[str]:
    """Sentences of a paragraph-style experience section; dated role lines are skipped."""
    sentences = []
    for line in text.split("\n"):
        if _YEAR_RE.search(line):
            continue
        for sentence in _SENTENCE_SPLIT_RE.split(line.strip()):
            if _word_count(sentence) >= _MIN_PROSE_SENTENCE_WORDS:
                sentences.append(sentence.strip())
    return sentences


def _document(parsed: ParsedResume) -> _Document:
    named = [section for section in parsed.sections if section.name != HEADER_SECTION]
    if named:
        narrative = "\n".join(s.text for s in named if s.name in _BULLET_SECTIONS)
        prose = "\n".join(s.text for s in named if s.name in _PROSE_SECTIONS)
    else:
        # No recognised headings at all: the whole text is all there is.
        narrative = prose = parsed.text
    statements, from_bullets = _bullets(narrative), True
    if not statements:
        statements, from_bullets = _prose_sentences(prose), False
    return _Document(
        parsed=parsed,
        words=_word_count(parsed.text),
        statements=statements,
        from_bullets=from_bullets,
        section_names=frozenset(section.name for section in named),
    )


# ------------------------------------------------------------------- results
@dataclass(frozen=True)
class _Suggestion:
    title: str
    detail: str
    examples: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class _Result:
    score: int
    detail: str
    suggestion: _Suggestion | None = None


def _quote(text: str) -> str:
    """A line from the resume, verbatim, cut at a word boundary when very long."""
    text = " ".join(text.split())
    if len(text) <= _MAX_EXAMPLE_CHARS:
        return text
    return text[:_MAX_EXAMPLE_CHARS].rsplit(" ", 1)[0].rstrip(" ,;:") + "..."


def _examples(lines: list[str]) -> list[str]:
    return [_quote(line) for line in dict.fromkeys(lines)][:MAX_EXAMPLES]


def _sentence(text: str) -> str:
    """First letter upper-cased (the rest untouched, unlike ``str.capitalize``), with a full stop."""
    return text[:1].upper() + text[1:] + ("" if text.endswith(".") else ".")


def _plural(count: int, word: str) -> str:
    return f"{count} {word}" if count == 1 else f"{count} {word}s"


def _join(items: list[str], conjunction: str = "and") -> str:
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} {conjunction} {items[-1]}"


def _unit(document: _Document) -> str:
    return "bullet" if document.from_bullets else "experience sentence"


# -------------------------------------------------------------------- checks
def _contact(document: _Document) -> _Result:
    parsed = document.parsed
    links = parsed.links or {}
    present = {
        "email": bool(parsed.emails),
        "phone": bool(parsed.phones),
        "profile link": any(links.get(key) for key in ("linkedin", "github", "portfolio")),
    }
    score = sum(points for name, points in _CONTACT_POINTS.items() if present[name])
    missing = [name for name in _CONTACT_POINTS if not present[name]]
    if not missing:
        return _Result(score, "Email, phone and a profile link found.")
    found = [name for name in _CONTACT_POINTS if present[name]]
    detail = (f"Found {_join(found)}; " if found else "") + f"no {_join(missing, 'or')}."
    wording = {
        "email": "an email address",
        "phone": "a phone number",
        "profile link": "a LinkedIn, GitHub or portfolio link",
    }
    return _Result(score, _sentence(detail.rstrip(".")), _Suggestion(
        "Complete your contact details",
        f"Add {_join([wording[name] for name in missing])} to the top of the resume so a recruiter "
        "can reach you and check your work.",
    ))


def _sections(document: _Document) -> _Result:
    present = set(document.section_names)
    if "projects" in present:
        present.add("experience")   # project work counts as experience for early careers
    missing = [name for name in _KEY_SECTIONS if name not in present]
    score = _SECTION_POINTS * (len(_KEY_SECTIONS) - len(missing))
    if not missing:
        return _Result(score, "Summary, experience, education and skills sections found.")
    advice = {
        "summary": "a two or three line summary at the top stating your role, experience and strengths",
        "experience": "an Experience section listing each role with its dates",
        "education": "an Education section with your degree, school and year",
        "skills": "a Skills section listing the tools and languages you use",
    }
    return _Result(
        score,
        f"No {_join(missing, 'or')} section.",
        _Suggestion(
            "Add the missing sections",
            "Add " + "; ".join(advice[name] for name in missing) + ". Clear headings make the resume easy "
            "to scan for people and for screening software.",
        ),
    )


def _has_number(statement: str) -> bool:
    without_years = _YEAR_RE.sub(" ", statement)
    return bool(_DIGIT_RE.search(without_years) or _NUMBER_WORD_RE.search(without_years))


def _impact(document: _Document) -> _Result:
    statements = document.statements
    if not statements:
        return _Result(0, "No bullet points or experience sentences found to check.", _Suggestion(
            "Describe your experience as bullet points",
            "Under each role, list what you achieved as short bullet points that start with a verb and "
            "end with a measurable result.",
        ))
    vague = [statement for statement in statements if not _has_number(statement)]
    quantified = len(statements) - len(vague)
    unit = _unit(document)
    score = min(100, round_half_up(100 * quantified / len(statements) / _IMPACT_TARGET))
    detail = f"{quantified} of {_plural(len(statements), unit)} include a number."
    if not vague:
        return _Result(score, detail)
    return _Result(score, detail, _Suggestion(
        "Add numbers to your results",
        f"{_plural(len(vague), unit)} {'describes' if len(vague) == 1 else 'describe'} work without a "
        "measurable outcome. Add "
        "the scale or the result: users, requests, money, time saved, a percentage.",
        _examples(vague),
    ))


def _verbs(document: _Document) -> _Result:
    statements = document.statements
    if not statements:
        # The impact check already asks for bullet points; one request is enough.
        return _Result(0, "No bullet points or experience sentences found to check.")
    weak = [s for s in statements if s.lower().startswith(_WEAK_OPENERS)]
    no_verb = [s for s in statements if s not in weak and not is_action_verb(s.split()[0])]
    strong = len(statements) - len(weak) - len(no_verb)
    unit = _unit(document)
    score = min(100, round_half_up(100 * strong / len(statements) / _VERB_TARGET))
    detail = f"{strong} of {_plural(len(statements), unit)} start with an action verb."
    if not weak and not no_verb:
        return _Result(score, detail)
    count = len(weak) + len(no_verb)
    single = count == 1
    opener = (
        f"{_plural(count, unit)} {'opens' if single else 'open'} with a weak phrase such as "
        '"Responsible for" or without a verb.'
    ) if weak else f"{_plural(count, unit)} {'does' if single else 'do'} not open with a verb."
    return _Result(score, detail, _Suggestion(
        "Start bullets with strong action verbs",
        f"{opener} Lead with what you did: Built, Led, Reduced, Launched, Automated.",
        _examples(weak + no_verb),
    ))


def _length(document: _Document) -> _Result:
    words = document.words
    low, high = _IDEAL_WORDS
    if low <= words <= high:
        return _Result(100, f"{words} words, a good length for one or two pages.")
    if words < low:
        if words < low // 2:
            score = round_half_up(40 * words / (low // 2))
        else:
            score = 40 + round_half_up(50 * (words - low // 2) / (low - low // 2))
        return _Result(score, f"{words} words; most strong resumes have {low} to {high}.", _Suggestion(
            "Add more detail",
            f"At {words} words the resume says little about what you did. Describe each role with three "
            "to five bullets covering what you built or improved and the result.",
        ))
    if words <= 1300:
        score = 100 - round_half_up(30 * (words - high) / 400)
    else:
        score = max(40, 70 - round_half_up(30 * (words - 1300) / 700))
    return _Result(score, f"{words} words; more than {high} is hard to read in one sitting.", _Suggestion(
        "Tighten it to two pages",
        f"At {words} words recruiters will skim. Keep the last ten years, merge similar bullets and "
        "drop duties that do not show a result.",
    ))


def _skills(document: _Document) -> _Result:
    skills = document.parsed.skills
    has_section = "skills" in document.section_names
    score = min(100, round_half_up(100 * len(skills) / _SKILLS_FOR_FULL_MARKS))
    if has_section:
        score = max(score, _SKILLS_SECTION_FLOOR)
    named = f": {', '.join(skills[:5])}" + (" and more" if len(skills) > 5 else "") if skills else ""
    detail = f"{_plural(len(skills), 'recognised skill')} found{named}."
    if not has_section:
        detail += " No dedicated skills section."
    if score >= 100:
        return _Result(score, detail)
    where = "your Skills section" if has_section else "a Skills section"
    return _Result(score, detail, _Suggestion(
        "List more of your skills",
        f"Name the languages, tools, platforms and methods you use in {where}, spelled the way job "
        "postings spell them, so they are found by search and screening.",
    ))


def _clarity(document: _Document) -> _Result:
    text = document.parsed.text
    lines = [_BULLET_MARK_RE.sub("", line) for line in text.split("\n")]
    long_ones = [s for s in document.statements if _word_count(s) > _LONG_BULLET_WORDS]
    first_person_lines = [line for line in lines if _FIRST_PERSON_CASED_RE.search(line)]
    first_person = len(_FIRST_PERSON_CASED_RE.findall(text))
    lowered = text.lower()
    buzzwords = [word for word in _BUZZWORDS if word in lowered]
    buzz_lines = [line for line in lines if any(word in line.lower() for word in buzzwords)]
    penalty = (
        min(_LONG_BULLET_MAX, _LONG_BULLET_PENALTY * len(long_ones))
        + min(_FIRST_PERSON_MAX, _FIRST_PERSON_PENALTY * first_person)
        + min(_BUZZWORD_MAX, _BUZZWORD_PENALTY * len(buzzwords))
    )
    score = max(0, 100 - penalty)
    problems = []
    if long_ones:
        problems.append(f"{_plural(len(long_ones), _unit(document))} over {_LONG_BULLET_WORDS} words")
    if first_person:
        problems.append(f"{_plural(first_person, 'first-person word')} (I, my, me)")
    if buzzwords:
        problems.append("buzzwords: " + ", ".join(f'"{word}"' for word in buzzwords))
    if not problems:
        return _Result(score, "Concise, with no first-person words or stock buzzwords.")
    fixes = []
    if long_ones:
        fixes.append(f"split statements longer than {_LONG_BULLET_WORDS} words")
    if first_person:
        fixes.append('drop "I" and "my" (resumes are written without a subject)')
    if buzzwords:
        fixes.append("replace self-descriptions with evidence")
    return _Result(score, _sentence("; ".join(problems)), _Suggestion(
        "Make the writing shorter and more direct",
        _sentence(_join(fixes)),
        _examples(long_ones + first_person_lines + buzz_lines),
    ))


_CHECK_FUNCTIONS: dict[str, Callable[[_Document], _Result]] = {
    "contact": _contact,
    "sections": _sections,
    "impact": _impact,
    "verbs": _verbs,
    "length": _length,
    "skills": _skills,
    "clarity": _clarity,
}


# ---------------------------------------------------------------- the report
def status_for(score: int) -> str:
    return "pass" if score >= PASS_AT else "warn" if score >= WARN_AT else "fail"


def grade_for(score: int) -> str:
    return next((label for below, label in GRADES if score < below), TOP_GRADE)


def analyze_parsed(parsed: ParsedResume) -> dict[str, object]:
    """The ``ResumeQuality`` shape of docs/API.md for an already parsed resume."""
    document = _document(parsed)
    results = {check_id: _CHECK_FUNCTIONS[check_id](document) for check_id, _, _ in CHECKS}
    total_weight = sum(weight for _, _, weight in CHECKS)
    score = round_half_up(
        sum(results[check_id].score * weight for check_id, _, weight in CHECKS) / total_weight
    )
    lost = {check_id: (100 - results[check_id].score) * weight for check_id, _, weight in CHECKS}
    ordered = sorted(
        (check_id for check_id, _, _ in CHECKS if results[check_id].suggestion and lost[check_id] > 0),
        key=lambda check_id: -lost[check_id],   # stable: ties keep the check order
    )
    return {
        "score": score,
        "grade": grade_for(score),
        "word_count": document.words,
        "checks": [
            {
                "id": check_id,
                "label": label,
                "score": results[check_id].score,
                "weight": weight,
                "status": status_for(results[check_id].score),
                "detail": results[check_id].detail,
            }
            for check_id, label, weight in CHECKS
        ],
        "suggestions": [
            {
                "check": check_id,
                "title": results[check_id].suggestion.title,
                "detail": results[check_id].suggestion.detail,
                "examples": results[check_id].suggestion.examples,
            }
            for check_id in ordered[:MAX_SUGGESTIONS]
        ],
        "ai_rewrite": None,
    }


def analyze(text: str) -> dict[str, object]:
    """``ResumeQuality`` for raw or cleaned resume text."""
    return analyze_parsed(parse_resume(text))
