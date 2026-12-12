import pytest

from config import Config
from parsing.text_cleaner import clean_text
from rag.embeddings import CachingEmbedder
from rag.pipeline import RagPipeline, calibrate, split_requirements
from tests.conftest import SAMPLE_JOB, SAMPLE_RESUME, FakeEmbedder

RESUME = clean_text(SAMPLE_RESUME)


# ------------------------------------------------------------- calibration
@pytest.mark.parametrize("similarity, expected", [
    (0.10, 0.0), (0.40, 0.0), (0.575, 0.5), (0.75, 1.0), (0.99, 1.0), (-0.5, 0.0),
])
def test_calibrate_is_linear_between_floor_and_ceiling(similarity, expected):
    assert calibrate(similarity, 0.40, 0.75) == pytest.approx(expected)


def test_calibrate_degenerate_band():
    assert calibrate(0.5, 0.6, 0.6) == 0.0 and calibrate(0.7, 0.6, 0.6) == 1.0


# ------------------------------------------------------------ requirements
def test_split_requirements_strips_bullets_labels_and_duplicates():
    job = (
        "About the role:\nRequirements\n"
        "- 5+ years building data pipelines with Python\n"
        "\u2022 Experience with Kafka and Kubernetes\n"
        "2) Strong SQL knowledge\n"
        "* strong sql knowledge\n"
        "SQL\n\n"
        "Nice to have:\n- Terraform experience"
    )
    assert split_requirements(job) == [
        "5+ years building data pipelines with Python",
        "Experience with Kafka and Kubernetes",
        "Strong SQL knowledge",
        "Terraform experience",
    ]


def test_split_requirements_splits_long_paragraphs_and_honours_limit():
    paragraph = " ".join(f"The candidate must know technology number {i} very well." for i in range(30))
    parts = split_requirements(paragraph, limit=5)
    assert len(parts) == 5 and parts[0] == "The candidate must know technology number 0 very well."


def test_split_requirements_falls_back_to_whole_text():
    assert split_requirements("Python") == ["Python"]
    assert split_requirements("  \n ") == []


# ----------------------------------------------------------------- scoring
def test_no_job_description_means_no_semantic_score(pipeline, embedder):
    result = pipeline.score_match(RESUME, "")
    assert (result.score, result.method, result.breakdown) == (None, None, [])
    assert embedder.document_calls == []                  # nothing embedded for nothing


def test_score_with_embeddings_returns_evidence_per_requirement(pipeline, monkeypatch):
    monkeypatch.setattr(Config, "RAG_SIMILARITY_FLOOR", 0.05)
    monkeypatch.setattr(Config, "RAG_SIMILARITY_CEILING", 0.45)
    result = pipeline.score_match(RESUME, SAMPLE_JOB)
    assert result.method == "embeddings"
    assert 0 < result.score < 100
    assert [row["requirement"] for row in result.breakdown] == split_requirements(SAMPLE_JOB)
    by_requirement = {row["requirement"]: row for row in result.breakdown}
    kafka = by_requirement["Experience with Kafka and Kubernetes"]
    terraform = by_requirement["Terraform experience is a plus"]
    assert kafka["section"] == "Experience" and "Kafka" in kafka["evidence"]
    assert kafka["similarity"] > terraform["similarity"]
    assert kafka["coverage"] > terraform["coverage"]
    for row in result.breakdown:
        assert set(row) == {"requirement", "section", "similarity", "coverage", "evidence"}
        assert 0 <= row["coverage"] <= 100 and -1.0 <= row["similarity"] <= 1.0
    # The score is exactly the mean coverage.
    mean = sum(calibrate(r["similarity"], 0.05, 0.45) for r in result.breakdown) / len(result.breakdown)
    assert result.score == pytest.approx(mean * 100, abs=1.0)


def test_relevant_resume_outscores_irrelevant_one(pipeline, monkeypatch):
    monkeypatch.setattr(Config, "RAG_SIMILARITY_FLOOR", 0.05)
    monkeypatch.setattr(Config, "RAG_SIMILARITY_CEILING", 0.45)
    chef = "Pat Baker\n\nExperience\nHead pastry chef at Le Four, 2015 - 2023\n- Croissants, sourdough, menus"
    assert pipeline.score_match(RESUME, SAMPLE_JOB).score > pipeline.score_match(chef, SAMPLE_JOB).score + 15


def test_scores_use_the_whole_range_not_a_narrow_band(pipeline, monkeypatch):
    """A resume that repeats the requirements scores near 100, an unrelated one near 0."""
    monkeypatch.setattr(Config, "RAG_CHUNK_SIZE", 60)      # one requirement per chunk
    monkeypatch.setattr(Config, "RAG_CHUNK_OVERLAP", 0)
    echo = "Sam Lee\n\nExperience\n" + "\n".join(split_requirements(SAMPLE_JOB))
    unrelated = "Pat Baker\n\nHobbies\nGardening, chess, hiking, watercolour painting"
    assert pipeline.score_match(echo, SAMPLE_JOB).score >= 95
    assert pipeline.score_match(unrelated, SAMPLE_JOB).score <= 5


def test_falls_back_to_tfidf_when_embeddings_fail(pipeline, embedder):
    embedder.fail = True
    result = pipeline.score_match(RESUME, SAMPLE_JOB)
    assert result.method == "tfidf" and result.breakdown == []
    assert isinstance(result.score, int) and 0 < result.score <= 100


def test_falls_back_to_tfidf_without_any_embedder():
    result = RagPipeline(None).score_match(RESUME, SAMPLE_JOB)
    assert result.method == "tfidf" and result.score is not None


def test_failed_provider_is_not_retried_immediately(pipeline, embedder):
    embedder.fail = True
    pipeline.score_match(RESUME, SAMPLE_JOB)
    embedder.fail = False                                  # provider recovers...
    assert pipeline.score_match(RESUME, SAMPLE_JOB).method == "tfidf"   # ...but we are still pausing
    pipeline._paused_until = 0.0                           # pause elapsed
    assert pipeline.score_match(RESUME, SAMPLE_JOB).method == "embeddings"


# ----------------------------------------------------------------- caching
def test_resume_is_embedded_once_across_scoring_and_chat(pipeline, embedder):
    pipeline.score_match(RESUME, SAMPLE_JOB)
    pipeline.retrieve(RESUME, "Does she know Kafka?")
    pipeline.retrieve(RESUME, "Where did she study?")
    pipeline.score_match(RESUME, SAMPLE_JOB)
    assert len(embedder.document_calls) == 1
    assert len(embedder.query_calls) == 4                  # uncached fake: one per call


def test_repeat_chat_is_free_with_the_caching_embedder():
    inner = FakeEmbedder()
    pipeline = RagPipeline(CachingEmbedder(inner, max_entries=100))
    for _ in range(3):
        pipeline.retrieve(RESUME, "Does she know Kafka?")
    assert len(inner.document_calls) == 1 and len(inner.query_calls) == 1


def test_index_cache_is_keyed_by_content(pipeline, embedder):
    pipeline.index_resume(RESUME)
    pipeline.index_resume(RESUME + "\nExtra line about Rust")
    pipeline.index_resume(RESUME)
    assert len(embedder.document_calls) == 2


# --------------------------------------------------------------- retrieval
def test_retrieve_returns_relevant_chunks_plus_header_in_document_order(pipeline):
    context = pipeline.retrieve(RESUME, "Which certifications does the candidate hold?", k=1)
    assert context.method == "embeddings"
    assert context.sources == ["Contact", "Certifications"]
    assert context.text.startswith("[Contact]\nJANE Q. DOE")
    assert "AWS Certified Solutions Architect" in context.text
    assert "Kafka" not in context.text                     # unrelated chunks stay out of the prompt


def test_retrieve_falls_back_to_full_text(pipeline, embedder):
    embedder.fail = True
    context = pipeline.retrieve(RESUME, "anything")
    assert (context.method, context.sources) == ("full_text", [])
    assert context.text == RESUME


def test_retrieve_with_empty_resume(pipeline):
    context = pipeline.retrieve("", "anything")
    assert context.method == "full_text" and context.text == ""
