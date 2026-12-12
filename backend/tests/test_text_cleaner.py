from parsing.text_cleaner import clean_text


def test_empty_and_none():
    assert clean_text(None) == ""
    assert clean_text("   \n\t ") == ""


def test_ligatures_and_typographic_punctuation():
    assert clean_text("pro\ufb01cient in \ufb02ask") == "proficient in flask"
    assert clean_text("2019\u20132021 \u2014 \u201cquoted\u201d it\u2019s") == '2019-2021 - "quoted" it\'s'


def test_invisible_characters_and_pdf_artefacts():
    assert "(cid:" not in clean_text("Hello (cid:12) World")
    assert clean_text("soft\u00adhyphen zero\u200bwidth \ufeffbom") == "softhyphen zerowidth bom"
    assert clean_text("non\u00a0breaking\u2003space") == "non breaking space"


def test_bullets_become_dashes_and_inline_separators():
    text = "\u2022 First item\n\uf0b7 Second item\n* Third item\no Fourth item\nPython \u2022 Java \u00b7 Go"
    assert clean_text(text) == "- First item\n- Second item\n- Third item\n- Fourth item\nPython | Java | Go"


def test_markdown_bold_and_ordinary_words_are_not_bullets():
    assert clean_text("**Skills**") == "**Skills**"
    assert clean_text("on call rotations\nopen source") == "on call rotations\nopen source"


def test_hyphenated_line_breaks_are_joined_only_for_lowercase_words():
    assert clean_text("develop-\nment of soft-\n  ware") == "development of software"
    assert clean_text("2019-\n2021") == "2019-\n2021"
    assert clean_text("Full-\nStack") == "Full-\nStack"


def test_page_markers_and_rules_removed():
    text = "Experience\nPage 1 of 2\n________\nMore\n2 / 3\n- 2 -\n=====\nEnd"
    assert clean_text(text) == "Experience\n\nMore\n\nEnd"


def test_letter_spaced_headings_are_collapsed():
    assert clean_text("S K I L L S") == "SKILLS"
    assert clean_text("W O R K   E X P E R I E N C E") == "WORK EXPERIENCE"
    assert clean_text("a b c") == "a b c"   # too short to be a spaced heading


def test_whitespace_is_normalised():
    assert clean_text("a  \t b\r\n\r\n\r\n\r\nc   \n   d\f e") == "a b\n\nc\nd\ne"


def test_cleaning_is_idempotent():
    messy = "\u2022 Jo\ufb01n \u2022 X\nS K I L L S\ndevelop-\nment\n\n\n\nPage 2\n2019\u20132021"
    once = clean_text(messy)
    assert clean_text(once) == once
