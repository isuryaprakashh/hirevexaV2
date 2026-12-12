from parsing.resume_parser import Section, parse_resume
from rag.chunker import chunk_sections
from tests.conftest import SAMPLE_RESUME


def test_chunks_carry_section_and_label_in_order():
    chunks = chunk_sections(parse_resume(SAMPLE_RESUME).sections, max_chars=700, overlap=100)
    assert [c.index for c in chunks] == list(range(len(chunks)))
    assert [c.section for c in chunks] == [
        "header", "summary", "experience", "education", "skills", "certifications",
    ]
    assert chunks[0].label == "Contact"
    assert chunks[2].embedding_text.startswith("Experience: Acme Corp")


def test_no_chunk_exceeds_max_chars_and_sections_never_mix():
    sections = [
        Section("experience", "Experience", "\n".join(f"- did thing number {i} with care" for i in range(40))),
        Section("skills", "Skills", "Python, SQL"),
    ]
    chunks = chunk_sections(sections, max_chars=200, overlap=40)
    assert len(chunks) > 3
    assert all(len(c.text) <= 200 for c in chunks)
    assert [c.section for c in chunks].count("skills") == 1
    assert chunks[-1].text == "Python, SQL"


def test_overlap_repeats_trailing_lines():
    lines = [f"line {i:02d} " + "x" * 30 for i in range(10)]
    chunks = chunk_sections([Section("experience", "", "\n".join(lines))], max_chars=120, overlap=45)
    for previous, current in zip(chunks, chunks[1:]):
        assert current.text.split("\n")[0] == previous.text.split("\n")[-1]
    # Every line appears at least once.
    joined = "\n".join(c.text for c in chunks)
    assert all(line in joined for line in lines)


def test_zero_overlap_has_no_repeats():
    lines = [f"line {i:02d} " + "x" * 30 for i in range(6)]
    chunks = chunk_sections([Section("experience", "", "\n".join(lines))], max_chars=120, overlap=0)
    assert sum(len(c.text.split("\n")) for c in chunks) == len(lines)


def test_very_long_line_is_split_at_sentences_then_words():
    paragraph = " ".join(f"Sentence number {i} is here." for i in range(30))
    chunks = chunk_sections([Section("summary", "", paragraph)], max_chars=150, overlap=0)
    assert all(len(c.text) <= 150 for c in chunks)
    assert " ".join(c.text.replace("\n", " ") for c in chunks) == paragraph


def test_unbreakable_token_is_cut_hard():
    chunks = chunk_sections([Section("other", "Blob", "a" * 500)], max_chars=120, overlap=0)
    assert all(len(c.text) <= 120 for c in chunks)
    assert sum(len(c.text.replace("\n", "")) for c in chunks) == 500
    assert chunks[0].label == "Blob"    # unknown sections keep their own heading


def test_empty_sections_produce_no_chunks():
    assert chunk_sections([]) == []
    assert chunk_sections([Section("skills", "Skills", " \n \n")]) == []
