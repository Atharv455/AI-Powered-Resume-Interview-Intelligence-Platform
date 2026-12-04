"""Document parsing abstraction. The pdfplumber implementation (sandboxed subprocess) arrives in Phase 3.

Error codes match docs/API_SPEC.md §1.2 so they can be passed through to the core API unchanged.
"""

from dataclasses import dataclass, field
from typing import Literal, Protocol

DocumentErrorCode = Literal[
    "PDF_EMPTY",
    "PDF_CORRUPTED",
    "PDF_ENCRYPTED",
    "PDF_NO_TEXT_LAYER",
    "PDF_TOO_MANY_PAGES",
    "PDF_PROCESSING_FAILED",
]


class DocumentParsingError(Exception):
    def __init__(self, code: DocumentErrorCode, message: str = "") -> None:
        super().__init__(message or code)
        self.code = code


@dataclass(frozen=True)
class DocumentSection:
    type: str
    heading: str | None
    text: str


@dataclass(frozen=True)
class ParsedDocument:
    pages: int
    text: str
    sections: list[DocumentSection]
    parser_version: str
    flags: dict[str, bool] = field(default_factory=dict)


class DocumentParser(Protocol):
    def parse(self, content: bytes, max_pages: int) -> ParsedDocument:
        """Raises DocumentParsingError for every invalid input; never returns partial garbage."""
        ...
