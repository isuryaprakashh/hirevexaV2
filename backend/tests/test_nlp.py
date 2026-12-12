import pytest

from nlp.skill_extractor import get_skill_extractor
from nlp.tfidf_matcher import tfidf_cosine

extractor = get_skill_extractor()


def test_plain_skills_and_aliases():
    text = "Built services in Python and TypeScript (ReactJS, Node.js), deployed on k8s with Postgres."
    assert extractor.extract(text) == [
        "kubernetes", "node.js", "postgresql", "python", "react", "typescript",
    ]


def test_symbols_and_dotted_names():
    found = extractor.extract("C++, C#, ASP.NET, .NET, Next.js and CI/CD.")
    assert found == [".net", "asp.net", "c#", "c++", "ci/cd", "next.js"]


def test_longest_match_wins():
    found = extractor.extract("Spring Boot and React Native apps")
    assert found == ["react native", "spring boot"]


def test_no_match_inside_longer_words():
    assert extractor.extract("javascripting reactive golangish dockerized") == []


@pytest.mark.parametrize("text", [
    "We go to market quickly and make sure to express ideas.",
    "Less is more in spring. A compute node in the shell of a company.",
    "R&D department, research and development",
])
def test_ambiguous_words_in_sentences_are_not_skills(text):
    assert extractor.extract(text) == []


@pytest.mark.parametrize("text, expected", [
    ("Languages: Python, Go, R", ["go", "python", "r"]),
    ("Python, Go and R", ["go", "python", "r"]),
    ("- Swift\n- Dart", ["dart", "swift"]),
    ("Go", ["go"]),
    ("Backend (Go/Rust)", ["go", "rust"]),
    ("Golang and Rust in production", ["go", "rust"]),
])
def test_ambiguous_words_in_lists_are_skills(text, expected):
    assert extractor.extract(text) == expected


def test_compare_matched_and_missing():
    matched, missing = extractor.compare("Python, Docker, React", "Need Python, Kubernetes and Docker")
    assert matched == ["docker", "python"]
    assert missing == ["kubernetes"]


def test_empty_text():
    assert extractor.extract("") == [] and extractor.extract(None) == []


def test_tfidf_bounds_and_ordering():
    job = "Python developer with Flask, Docker and PostgreSQL experience"
    close = "Experienced Python developer: Flask APIs, Docker, PostgreSQL"
    far = "Pastry chef specialising in croissants and sourdough bread"
    assert tfidf_cosine(job, job) == pytest.approx(1.0)
    assert tfidf_cosine(job, far) == 0.0 < tfidf_cosine(job, close) < 1.0


def test_tfidf_empty_inputs():
    assert tfidf_cosine("", "x") == 0.0
    assert tfidf_cosine(None, None) == 0.0
    assert tfidf_cosine("the and of", "the and of") == 0.0   # stopwords only
