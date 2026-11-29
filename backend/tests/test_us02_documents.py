"""US-02 tests that need no database: file storage and the visibility rule.
Run from backend/:  python -m pytest tests/test_us02_documents.py -q"""
import pytest

from documents import storage
from documents.service import can_see_document


@pytest.fixture(autouse=True)
def _storage_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("STORAGE_DIR", str(tmp_path))


def test_save_writes_the_file_under_the_contract_id(tmp_path):
    relative = storage.save("c-123", "agreement.pdf", b"%PDF-1.4 test")
    assert relative.startswith("c-123/")
    assert (tmp_path / relative).read_bytes() == b"%PDF-1.4 test"


def test_two_uploads_of_the_same_name_do_not_overwrite_each_other():
    first = storage.save("c-123", "agreement.pdf", b"v1")
    second = storage.save("c-123", "agreement.pdf", b"v2")
    assert first != second
    assert storage.resolve(first).read_bytes() == b"v1"
    assert storage.resolve(second).read_bytes() == b"v2"


@pytest.mark.parametrize("hostile,expected", [
    ("../../etc/passwd.pdf", "passwd.pdf"),
    ("C:\\Users\\me\\contract v2.pdf", "contract_v2.pdf"),
    ("%%%.pdf", "document.pdf"),
])
def test_safe_filename_removes_paths_and_odd_characters(hostile, expected):
    assert storage.safe_filename(hostile) == expected


def test_display_name_never_contains_a_path():
    assert storage.display_name("C:\\Users\\me\\contract.pdf") == "contract.pdf"
    assert storage.display_name("../../x.docx") == "x.docx"


def test_resolve_refuses_paths_outside_the_storage_folder():
    with pytest.raises(ValueError):
        storage.resolve("../outside.pdf")


@pytest.mark.parametrize("name,ok", [("a.pdf", True), ("a.DOCX", True), ("a.doc", True),
                                      ("a.exe", False), ("a", False), ("a.pdf.exe", False),
                                      (".pdf", False)])
def test_only_pdf_and_word_extensions_are_allowed(name, ok):
    assert (storage.extension_of(name) in storage.ALLOWED_EXTENSIONS) is ok


@pytest.mark.parametrize("role,access,visible", [
    ("LEGAL", "ALL", True), ("FINANCE", "ALL", True),
    ("LEGAL", "LEGAL", True), ("FINANCE", "LEGAL", False),
    ("FINANCE", "FINANCE", True), ("LEGAL", "FINANCE", False),
    ("PROCUREMENT", "LEGAL", False), ("AUDITOR", "FINANCE", False),
])
def test_restricted_documents_are_only_visible_to_their_role(role, access, visible):
    assert can_see_document(role, access) is visible