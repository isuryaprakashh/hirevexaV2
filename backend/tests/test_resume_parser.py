from datetime import date

import pytest

from parsing.resume_parser import (
    extract_date_ranges,
    extract_education,
    extract_emails,
    extract_links,
    extract_name,
    extract_phones,
    extract_stated_years,
    extract_summary,
    is_valid_email,
    months_covered,
    parse_resume,
    split_sections,
)
from tests.conftest import SAMPLE_RESUME

TODAY = date(2025, 1, 15)


# ------------------------------------------------------------------ emails
def test_emails_all_found_lowercased_deduplicated_in_order():
    text = "Contact: Jane.Doe@Example.com, j.doe+jobs@mail.co.uk; jane.doe@example.com."
    assert extract_emails(text) == ["jane.doe@example.com", "j.doe+jobs@mail.co.uk"]


@pytest.mark.parametrize("text", ["no at sign here", "user@localhost", "@handle", "a@b.c", "x@.com"])
def test_non_emails_are_ignored(text):
    assert extract_emails(text) == []


def test_email_trailing_punctuation_not_included():
    assert extract_emails("Mail me at john_doe-1@sub.example.org.") == ["john_doe-1@sub.example.org"]


def test_is_valid_email():
    assert is_valid_email("a.b@example.com")
    assert not is_valid_email("a.b@example.com\nBcc: evil@example.com")
    assert not is_valid_email("")
    assert not is_valid_email("two@example.com three@example.com")


# ------------------------------------------------------------------ phones
@pytest.mark.parametrize("text, expected", [
    ("+1-555-123-4567", "+1-555-123-4567"),
    ("Phone: (555) 123-4567", "(555) 123-4567"),
    ("(555)123-4567", "(555)123-4567"),
    ("555.123.4567", "555.123.4567"),
    ("+91 98765 43210", "+91 98765 43210"),
    ("Mobile 9876543210", "9876543210"),
    ("+44 (0)20 7946 0958", "+44 (0)20 7946 0958"),
    ("+358 9 123 4567", "+358 9 123 4567"),
    ("0049 30 1234567", "0049 30 1234567"),
    ("call 555-123-4567 ext. 89", "555-123-4567 ext. 89"),
    ("San Francisco, CA 94105 (415) 555-0134", "(415) 555-0134"),
])
def test_phone_formats(text, expected):
    assert extract_phones(text) == [expected]


@pytest.mark.parametrize("text", [
    "2019 - 2021",
    "2019-2021",
    "2018-2021 2022-2023",
    "2018-2021 2022",
    "Jan 2019 - Present",
    "01/2019 - 03/2021",
    "2019-01-15 2020-02",
    "CA 94105-1234",
    "Pin 560001",
    "Employee id 1234567",
    "GPA 3.85 / 4.00",
    "Revenue grew 150 200 percent",
    "linkedin.com/in/jane-doe-1234567890",
    "https://example.com/u/5551234567",
    "user5551234567@example.com",
])
def test_things_that_are_not_phones(text):
    assert extract_phones(text) == []


def test_multiple_phones_deduplicated_by_digits():
    text = "Tel +1 555 123 4567 / 555-987-6543\nAlt: +1-555-123-4567"
    assert extract_phones(text) == ["+1 555 123 4567", "555-987-6543"]


def test_phone_does_not_span_lines():
    assert extract_phones("Zip 94105\n555 1234") == []


# ------------------------------------------------------------------- links
def test_links_classified():
    header = "Jane Doe\nlinkedin.com/in/janedoe | https://github.com/janedoe/ | janedoe.dev"
    text = header + "\n\nExperience\nSee https://acme.example.com/case-study. Also www.kaggle.com/janedoe"
    links = extract_links(text, header)
    assert links["linkedin"] == "https://linkedin.com/in/janedoe"
    assert links["github"] == "https://github.com/janedoe/"
    assert links["portfolio"] == "https://janedoe.dev"
    assert links["other"] == ["https://acme.example.com/case-study", "https://www.kaggle.com/janedoe"]


def test_links_ignore_emails_and_technology_names():
    header = "John Roe\njohn@roe-mail.com\nSkilled in ASP.NET and Node.js"
    links = extract_links(header, header)
    assert links == {"linkedin": None, "github": None, "portfolio": None, "other": []}


def test_url_outside_header_is_not_the_portfolio():
    links = extract_links("Jane Doe\n\nExperience\nBuilt https://shop.example.com", "Jane Doe")
    assert links["portfolio"] is None
    assert links["other"] == ["https://shop.example.com"]


def test_duplicate_links_with_and_without_scheme():
    text = "github.com/jane and https://github.com/jane and http://www.github.com/jane"
    links = extract_links(text, text)
    assert links["github"] == "https://github.com/jane"
    assert links["other"] == []


# ---------------------------------------------------------------- sections
def test_section_detection_with_synonyms_and_decoration():
    text = (
        "Jane Doe\njane@example.com\n\n"
        "## About Me\nI build things.\n\n"
        "EMPLOYMENT HISTORY:\nAcme 2019-2021\n\n"
        "Academic Background\nBSc Physics\n\n"
        "Tools & Technologies\nPython\n\n"
        "**Side Projects**\nA robot\n\n"
        "Licenses & Certifications\nPMP\n\n"
        "Hobbies\nChess"
    )
    sections = split_sections(text)
    assert [s.name for s in sections] == [
        "header", "summary", "experience", "education", "skills", "projects", "certifications", "other",
    ]
    assert sections[2].title == "EMPLOYMENT HISTORY"
    assert sections[2].text == "Acme 2019-2021"
    assert sections[-1].text == "Chess"


def test_inline_heading_with_content():
    sections = split_sections("John Roe\nSkills: Python, SQL\nEducation: BSc Maths")
    assert [(s.name, s.text) for s in sections] == [
        ("header", "John Roe"), ("skills", "Python, SQL"), ("education", "BSc Maths"),
    ]


def test_sentences_containing_heading_words_are_not_headings():
    text = "John Roe\nI have experience in education and skills development across projects."
    assert [s.name for s in split_sections(text)] == ["header"]


def test_no_headings_gives_single_header_section():
    sections = split_sections("just some text\nwith two lines")
    assert len(sections) == 1 and sections[0].name == "header"


# -------------------------------------------------------------------- name
@pytest.mark.parametrize("header, expected", [
    ("John Doe\njohn@example.com", "John Doe"),
    ("JANE Q. DOE | Senior Data Engineer", "Jane Q. Doe"),
    ("RESUME\n\nMary-Jane O'Neil\n+1 555 123 4567", "Mary-Jane O'Neil"),
    ("Curriculum Vitae\nName: Jos\u00e9 Garc\u00eda L\u00f3pez", "Jos\u00e9 Garc\u00eda L\u00f3pez"),
    ("john@example.com | 555-123-4567\nwww.john.dev\nJohn Smith, PMP", "John Smith"),
    ("Senior Software Engineer\nAlan Turing", "Alan Turing"),
    ("123 Main Street\nSpringfield 12345\nGrace Hopper", "Grace Hopper"),
])
def test_name_extraction(header, expected):
    assert extract_name(header) == expected


@pytest.mark.parametrize("header", [
    "",
    "john@example.com\n555-123-4567",
    "Senior Software Engineer\nData Analyst",
    "A very long line that is clearly a sentence and not a name at all",
    "Madonna",
])
def test_name_absent_returns_empty_string(header):
    assert extract_name(header) == ""


# ------------------------------------------------------------- experience
@pytest.mark.parametrize("text, expected", [
    ("5+ years of experience in backend", 5.0),
    ("Over 7 yrs of professional software development experience", 7.0),
    ("Experience: 4 years", 4.0),
    ("3.5 years experience; previously 2 years of experience in QA", 3.5),
    ("experience of more than 12 years", 12.0),
    ("worked there for 3 years", None),
    ("99 years of experience", None),
    ("I am 25 years old", None),
])
def test_stated_years(text, expected):
    assert extract_stated_years(text) == expected


@pytest.mark.parametrize("text, months", [
    ("Jan 2019 - Mar 2019", 3),             # end month inclusive
    ("January 2020 to December 2020", 12),
    ("Sept. 2018 \u2013 Feb, 2019", 6),
    ("03/2016 - 12/2018", 34),
    ("2018-2021", 36),                      # bare years: exact difference
    ("2018 - 2021", 36),
    ("Jun '19 - Aug '19", 3),
    ("Jan 2024 - Present", 13),             # pinned today = Jan 2025, inclusive
    ("2023 - current", 25),
    ("Nov 2024 until now", 3),
])
def test_date_range_lengths(text, months):
    assert months_covered(extract_date_ranges(text, TODAY)) == months


@pytest.mark.parametrize("text", [
    "2021 - 2019",              # reversed
    "2030 - 2032",              # entirely in the future
    "1890 - 1900",              # not a career
    "2020 - 2020",              # zero length
    "Released version 2019 and then 2021",
    "Call 555-2019-2021 now",
    "ISBN 12019-20213",
])
def test_invalid_ranges_ignored(text):
    assert extract_date_ranges(text, TODAY) == []


def test_future_end_is_clamped_to_today():
    assert months_covered(extract_date_ranges("Jan 2024 - Dec 2030", TODAY)) == 13


def test_overlapping_and_adjacent_ranges_are_merged():
    text = "Jan 2018 - Dec 2019\nJun 2019 - Dec 2020\n2015 - 2016\nMar 2019 - Apr 2019"
    # 2018-01..2020-12 is 36 months once merged, plus 12 for 2015-2016.
    assert months_covered(extract_date_ranges(text, TODAY)) == 48


def test_years_experience_computed_from_experience_section_only():
    text = (
        "John Roe\n\nExperience\nAcme, Jan 2020 - Dec 2021\nBeta, Jan 2021 - Dec 2022\n\n"
        "Education\nBSc, 2010 - 2014"
    )
    parsed = parse_resume(text, today=TODAY)
    assert parsed.years_experience == 3.0
    assert parsed.years_experience_source == "date_ranges"


def test_years_experience_prefers_larger_of_stated_and_computed():
    stated_wins = parse_resume("Jo Roe\n10 years of experience\nExperience\nAcme 2020 - 2022", today=TODAY)
    assert (stated_wins.years_experience, stated_wins.years_experience_source) == (10.0, "stated")
    computed_wins = parse_resume("Jo Roe\n2 years of experience with Go\nExperience\nAcme 2015 - 2022", today=TODAY)
    assert (computed_wins.years_experience, computed_wins.years_experience_source) == (7.0, "date_ranges")


def test_years_experience_without_headings_skips_nothing_but_still_works():
    parsed = parse_resume("Jo Roe\nAcme Corp, Jan 2020 - Dec 2020", today=TODAY)
    assert parsed.years_experience == 1.0


def test_years_experience_none_when_no_signal():
    parsed = parse_resume("Jo Roe\nI like computers.", today=TODAY)
    assert parsed.years_experience is None and parsed.years_experience_source is None


# --------------------------------------------------------------- education
def test_education_degrees_and_levels():
    text = (
        "Jo Roe\n\nEducation\n"
        "Ph.D. in Physics, MIT, 2020\n"
        "M.Tech, Computer Science - IIT Bombay\n"
        "MS, Stanford University\n"
        "Bachelor of Science in Mathematics\n"
        "BE (Electronics), Anna University\n"
        "Higher Secondary, City School\n"
        "Dean's list 2014"
    )
    sections = split_sections(text)
    levels = [e["level"] for e in extract_education(text, sections)]
    assert levels == ["doctorate", "master", "master", "bachelor", "bachelor", "school"]


def test_short_degree_abbreviations_only_count_in_education_section():
    text = "Jo Roe\nBE the change. MS Office, BA analyst.\n\nExperience\nScrum Master certified at ME Corp"
    assert extract_education(text, split_sections(text)) == []


def test_degree_found_outside_education_section_when_unambiguous():
    text = "Jo Roe\nI hold an MBA from INSEAD and a B.Tech from NIT."
    found = extract_education(text, split_sections(text))
    assert [e["level"] for e in found] == ["master"]   # one line, highest level wins


# ----------------------------------------------------------------- summary
def test_summary_from_section_is_truncated_at_word_boundary():
    long_text = "word " * 200
    sections = split_sections("Jo Roe\nSummary\n" + long_text)
    summary = extract_summary("", sections)
    assert summary.endswith("...") and len(summary) <= 403 and "  " not in summary


def test_summary_falls_back_to_first_prose_line():
    text = "Jo Roe\njo@example.com\nSeasoned engineer who enjoys building reliable distributed systems at scale.\nSkills\nPython"
    assert extract_summary(text, split_sections(text)).startswith("Seasoned engineer")


def test_summary_empty_when_no_prose():
    text = "Jo Roe\njo@example.com\nPython\nSQL"
    assert extract_summary(text, split_sections(text)) == ""


# ------------------------------------------------------------- end to end
def test_parse_full_resume():
    parsed = parse_resume(SAMPLE_RESUME, today=TODAY)
    assert parsed.name == "Jane Q. Doe"
    assert parsed.email == "jane.doe@example.com"
    assert parsed.phone == "(415) 555-0134"
    assert parsed.links["linkedin"] == "https://linkedin.com/in/janedoe"
    assert parsed.links["github"] == "https://github.com/janedoe"
    assert parsed.links["portfolio"] == "https://janedoe.dev"
    assert parsed.summary.startswith("Data engineer with 7+ years")
    assert [s.name for s in parsed.sections] == [
        "header", "summary", "experience", "education", "skills", "certifications",
    ]
    # Mar 2016 .. Jan 2025 inclusive = 107 months; education dates are ignored.
    assert parsed.years_experience == 8.9
    assert parsed.education[0]["level"] == "bachelor"
    assert {"python", "kafka", "kubernetes", "sql", "docker", "go", "r", "flask", "postgresql", "aws"} <= set(parsed.skills)


def test_to_dict_keeps_original_contract_and_adds_fields():
    data = parse_resume(SAMPLE_RESUME, today=TODAY).to_dict()
    assert {"name", "email", "phone", "summary"} <= set(data)
    assert isinstance(data["name"], str) and isinstance(data["summary"], str)
    assert set(data) >= {"emails", "phones", "links", "years_experience", "education", "skills", "sections"}
    assert "header" not in data["sections"]


def test_parse_empty_and_garbage_inputs():
    for text in (None, "", "   \n ", "\x00\x01\x02", "@@@@ #### 1234"):
        parsed = parse_resume(text)
        data = parsed.to_dict()
        assert data["name"] == "" and data["email"] == "" and data["phone"] == ""
        assert data["years_experience"] is None


def test_parse_messy_pdf_style_text():
    messy = (
        "\ufeffR E S U M E\n"
        "\uf0b7 RAHUL  SHARMA\u00a0\n"
        "E-mail : rahul.sharma@mail.in  \u2022  Mob: +91-98765 43210\n"
        "Page 1 of 2\n"
        "C A R E E R   O B J E C T I V E\n"
        "To work in a chal-\nlenging environment using Python & Django.\n"
        "PROFESSIONAL EXPERIENCE\n"
        "Infosys Ltd \u2013 Systems Engineer (July 2019 \u2013 till date)\n"
        "\u2022 Worked on REST APIs, MySQL\n"
        "ACADEMIC QUALIFICATIONS\n"
        "B.E. (CSE) \u2013 Anna University \u2013 2015 \u2013 2019\n"
    )
    parsed = parse_resume(messy, today=TODAY)
    assert parsed.name == "Rahul Sharma"
    assert parsed.email == "rahul.sharma@mail.in"
    assert parsed.phone == "+91-98765 43210"
    assert parsed.summary == "To work in a challenging environment using Python & Django."
    assert [s.name for s in parsed.sections] == ["header", "summary", "experience", "education"]
    assert parsed.years_experience == 5.6    # Jul 2019 .. Jan 2025 inclusive = 67 months
    assert parsed.education[0]["level"] == "bachelor"
    assert {"python", "django", "mysql", "rest api"} <= set(parsed.skills)
