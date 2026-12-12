# The RAG pipeline in plain words

RAG = Retrieval-Augmented Generation: instead of handing the AI model the whole
resume and hoping, we first *find* the parts that matter and give it only those.

```
 resume file
     |
 1. PARSE      services/file_service.py   PDF/DOCX/TXT -> raw text
               parsing/text_cleaner.py    fix ligatures, bullets, broken lines
               parsing/resume_parser.py   regex -> name, contacts, sections, ...
     |
 2. CHUNK      rag/chunker.py             each section -> pieces of <= 700 chars,
                                          every piece remembers its section
     |
 3. EMBED      rag/embeddings.py          each piece -> a vector (list of numbers);
                                          texts with similar meaning get similar vectors
     |
 4. STORE      rag/vector_store.py        vectors kept in memory, one small index per
                                          resume, cached by a hash of the resume text
     |
 5. RETRIEVE   rag/pipeline.py            question/requirement -> vector -> the closest
                                          resume pieces (cosine similarity)
     |
 6. GENERATE   services/chat_service.py   the LLM answers using only those pieces
               services/scoring.py        the LLM reviews the resume; scores are blended
```

## What each step is for

| Step | Why it exists |
|------|---------------|
| Parse | Regexes cannot read PDFs. Clean text first, then pull out the structured facts that never need AI (email, phone, sections, years of experience). |
| Chunk | One vector for a whole resume blurs everything together. Small, section-labelled pieces keep each fact findable and let us say *where* an answer came from. |
| Embed | A dedicated embedding model (`nomic-embed-text` on Ollama, or `gemini-embedding-001`) is used, not the chat model. Documents and questions are embedded with different task markers, which is how these models are trained. Identical text is never embedded twice (sha256 LRU cache) and all pieces go in one batched request. |
| Store | Vectors are normalised once so similarity is a dot product (NumPy when installed). The index for a resume is cached by content hash: the analysis and every later "Ask AI" question about that candidate use the same stored text, so each question after the first costs one tiny query embedding. |
| Retrieve | For chat: top `RAG_TOP_K` pieces for the question, plus the contact block. For scoring: each job requirement finds its single best piece. |
| Generate | The LLM (Gemini if configured, otherwise Ollama) only sees the retrieved pieces, wrapped in tags and marked as untrusted data. |

## How the match score is computed

1. The requirement lines are the job's `requirements` list. A job without one
   (the free fit check against a pasted description or a live listing) has its
   description split into requirement lines (`split_requirements`).
2. Each requirement is embedded as a *query* and compared with every resume chunk.
3. The best chunk's cosine similarity is calibrated to a 0-100 coverage value:
   at or below `RAG_SIMILARITY_FLOOR` (0.40) is 0, at or above
   `RAG_SIMILARITY_CEILING` (0.75) is 100, linear in between. These two numbers
   are heuristics. Tune them in `.env` against resumes you have judged by hand.
4. `semantic_score` = the average coverage of all requirements.
5. `score` = 60 % `semantic_score` + 40 % `llm_score` when both exist. If one is
   missing the other is used alone; if both are missing the score is `null`.
   Nothing is ever replaced by a made-up default.

The API returns the evidence under `resume.evidence` (and in the fit check):
`[{requirement, excerpt, section, similarity}]`.

## When embeddings are not available

If Ollama is not running, the embedding model is not pulled, or Gemini has no
key, nothing crashes:

* scoring falls back to TF-IDF word overlap (`nlp/tfidf_matcher.py`) and the
  response says `"semantic_method": "tfidf"`;
* "Ask AI" answers from the full resume text and returns no `sources`.

## Setup

```
ollama pull nomic-embed-text     # embeddings (default provider)
ollama pull llama3.2             # chat / analysis
```

Or set `EMBEDDING_PROVIDER=gemini` with `GEMINI_API_KEY` and `pip install google-genai`.
