"""Uploaded file -> plain text. Nothing else.

Understanding the text (names, emails, sections) is the job of ``parsing/``.
PDF and DOCX libraries are imported lazily so a missing optional library only
disables its own format.
"""
from __future__ import annotations

import logging
from typing import BinaryIO

from config import Config

logger = logging.getLogger(__name__)

_TEXT_ENCODINGS = ("utf-8-sig", "utf-16", "cp1252", "latin-1")


class FileExtractionError(ValueError):
    """The file could not be read. The message is safe to show to the user."""


def allowed_file(filename: str | None) -> bool:
    """True when the filename has a supported extension."""
    return bool(filename) and "." in filename and (
        filename.rsplit(".", 1)[1].lower() in Config.ALLOWED_EXTENSIONS
    )


def extract_text(stream: BinaryIO, filename: str) -> str:
    """Return the raw text of an uploaded resume.

    Raises ``FileExtractionError`` for unsupported, corrupt or unreadable files.
    """
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if extension == "pdf":
        text = _extract_pdf(stream)
    elif extension == "docx":
        text = _extract_docx(stream)
    elif extension == "txt":
        text = _extract_txt(stream)
    else:
        raise FileExtractionError("Unsupported file type. Use .txt, .pdf, or .docx")
    logger.info("Extracted %d characters from a .%s upload", len(text), extension)
    return text


def _extract_pdf(stream: BinaryIO) -> str:
    try:
        from pypdf import PdfReader
        from pypdf.errors import PyPdfError
    except ImportError as error:
        raise FileExtractionError("PDF support is not installed on the server (pypdf)") from error
    try:
        reader = PdfReader(stream)
        if reader.is_encrypted:
            raise FileExtractionError("The PDF is password-protected")
        pages = [page.extract_text() or "" for page in reader.pages]
    except FileExtractionError:
        raise
    except (PyPdfError, ValueError, OSError, KeyError, TypeError) as error:
        raise FileExtractionError("The PDF could not be read. It may be corrupt.") from error
    return "\n".join(pages)


def _extract_docx(stream: BinaryIO) -> str:
    try:
        import docx
    except ImportError as error:
        raise FileExtractionError("DOCX support is not installed on the server (python-docx)") from error
    try:
        document = docx.Document(stream)
    except Exception as error:   # python-docx raises zipfile, KeyError and its own errors
        raise FileExtractionError("The DOCX file could not be read. It may be corrupt.") from error
    lines = [paragraph.text for paragraph in document.paragraphs]
    # Many resume templates put the whole layout in tables.
    for table in document.tables:
        for row in table.rows:
            cells = dict.fromkeys(cell.text.strip() for cell in row.cells)   # merged cells repeat
            lines.append(" | ".join(cell for cell in cells if cell))
    return "\n".join(lines)


def _extract_txt(stream: BinaryIO) -> str:
    content = stream.read()
    for encoding in _TEXT_ENCODINGS:
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise FileExtractionError("The text file could not be decoded")
