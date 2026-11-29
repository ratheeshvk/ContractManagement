"""storage.py: reads and writes the uploaded files on local disk (part of the data-access layer).
Files live under STORAGE_DIR (default: <repo root>/storage) as <contract_id>/<random>_<safe name>.
The database keeps only the path relative to that folder."""
import os
import re
import uuid
from pathlib import Path
from typing import Union

ALLOWED_EXTENSIONS = {".pdf", ".doc", ".docx"}


def storage_root() -> Path:
    configured = os.getenv("STORAGE_DIR")
    root = Path(configured) if configured else Path(__file__).resolve().parent.parent.parent / "storage"
    return root.resolve()


def max_upload_bytes() -> int:
    return int(os.getenv("MAX_UPLOAD_MB", "10")) * 1024 * 1024


def display_name(original: str) -> str:
    """The name shown to users: the file name only, never a path (handles C:\\dir\\x.pdf too)."""
    name = (original or "").replace("\\", "/").split("/")[-1].strip()
    return name[:255]


def extension_of(name: str) -> str:
    return os.path.splitext(name)[1].lower()


def safe_filename(original: str) -> str:
    """A filesystem-safe version of the name; keeps the extension."""
    stem, ext = os.path.splitext(display_name(original))
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._")[:80] or "document"
    ext = re.sub(r"[^a-z0-9.]", "", ext.lower())[:10]
    return stem + ext


def save(contract_id: Union[str, uuid.UUID], original_name: str, content: bytes) -> str:
    """Write the file and return its path relative to the storage folder."""
    relative = f"{contract_id}/{uuid.uuid4().hex}_{safe_filename(original_name)}"
    target = storage_root() / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return relative


def delete(relative_path: str) -> None:
    try:
        resolve(relative_path).unlink(missing_ok=True)
    except ValueError:
        pass


def resolve(relative_path: str) -> Path:
    """Absolute path of a stored file. Raises ValueError if it would leave the storage folder."""
    root = storage_root()
    target = (root / relative_path).resolve()
    if root != target and root not in target.parents:
        raise ValueError("path escapes the storage folder")
    return target