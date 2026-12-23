"""Session-isolated local file storage service with path-traversal guards (DB-02)."""

from __future__ import annotations

import hashlib
import re
from pathlib import Path

_SAFE_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
_ALLOWED_SUBDIRS = {"raw", "cleaned", "reports"}
_ALLOWED_EXTENSIONS = {".csv", ".md"}


class StorageSecurityError(ValueError):
    """Raised when a path escapes storage root or contains invalid identifiers."""


class StorageValidationError(ValueError):
    """Raised when a file violates extension or size limits."""


def compute_sha256(data: bytes) -> str:
    """Return the hex SHA-256 digest of raw bytes."""
    return hashlib.sha256(data).hexdigest()


class LocalFileStorage:
    """Manages session-isolated directories: `{root}/sessions/{session_id}/{raw,cleaned,reports}`."""

    def __init__(self, root_dir: str | Path, *, max_upload_size_mb: int = 20) -> None:
        self._root = Path(root_dir).resolve()
        self._root.mkdir(parents=True, exist_ok=True)
        self._max_bytes = max_upload_size_mb * 1024 * 1024

    @property
    def root(self) -> Path:
        return self._root

    def _validate_token(self, value: str, *, label: str) -> str:
        if not value or "/" in value or "\\" in value or ".." in value:
            raise StorageSecurityError(f"Unsafe {label}: path traversal characters rejected.")
        if not _SAFE_ID_PATTERN.match(value):
            raise StorageSecurityError(f"Invalid {label} format.")
        return value

    def resolve_safe_path(self, *parts: str) -> Path:
        """Resolve a path strictly inside `self._root`, raising on escape."""
        candidate = self._root.joinpath(*parts).resolve()
        try:
            candidate.relative_to(self._root)
        except ValueError as exc:
            raise StorageSecurityError(
                f"Resolved path escapes configured storage root: {candidate}"
            ) from exc
        return candidate

    def get_session_dir(self, session_id: str, subdir: str) -> Path:
        safe_session = self._validate_token(session_id, label="session_id")
        if subdir not in _ALLOWED_SUBDIRS:
            raise StorageSecurityError(f"Unsupported storage subdirectory: {subdir}")
        path = self.resolve_safe_path("sessions", safe_session, subdir)
        path.mkdir(parents=True, exist_ok=True)
        return path

    def save_bytes(
        self,
        *,
        session_id: str,
        subdir: str,
        filename: str,
        data: bytes,
    ) -> tuple[Path, str]:
        """Validate, save bytes in a session-isolated directory, and return `(path, sha256)`."""
        safe_name = self._validate_token(Path(filename).name, label="filename")
        # Also reject raw input containing traversal or directory separators
        if filename != Path(filename).name or ".." in filename:
            raise StorageSecurityError("Filename must not contain directory segments or '..'.")

        ext = Path(safe_name).suffix.lower()
        if ext not in _ALLOWED_EXTENSIONS:
            raise StorageValidationError(
                f"Unsupported file extension '{ext}'. Allowed: {sorted(_ALLOWED_EXTENSIONS)}"
            )

        if len(data) == 0:
            raise StorageValidationError("Uploaded file is empty.")
        if len(data) > self._max_bytes:
            raise StorageValidationError(
                f"File size ({len(data)} bytes) exceeds limit ({self._max_bytes} bytes)."
            )

        target_dir = self.get_session_dir(session_id, subdir)
        target_path = self.resolve_safe_path("sessions", session_id, subdir, safe_name)
        target_dir.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(data)
        return target_path, compute_sha256(data)

    def read_bytes_safe(self, path: str | Path) -> bytes:
        """Read a file strictly inside `self._root`."""
        resolved = Path(path).resolve()
        try:
            resolved.relative_to(self._root)
        except ValueError as exc:
            raise StorageSecurityError("Attempted read outside storage root.") from exc
        if not resolved.is_file():
            raise FileNotFoundError(f"Stored file not found: {resolved}")
        return resolved.read_bytes()
