"""Security-hardened path, archive, and repository URL validation utilities."""

import re
import stat
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import urlparse


IGNORED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "env",
    ".env",
    "__pycache__",
    ".pytest_cache",
    ".ruff_cache",
    ".mypy_cache",
    "node_modules",
    ".tox",
    "dist",
    "build",
}

BINARY_EXTENSIONS = {
    ".pyc",
    ".pyo",
    ".pyd",
    ".so",
    ".dll",
    ".exe",
    ".bin",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".ico",
    ".webp",
    ".svgz",
    ".pdf",
    ".zip",
    ".tar",
    ".gz",
    ".bz2",
    ".xz",
    ".7z",
    ".db",
    ".sqlite",
    ".sqlite3",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
    ".otf",
    ".mp3",
    ".mp4",
    ".wav",
}

_GITHUB_PATH_RE = re.compile(r"^/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/?$")


class SecurityValidationError(ValueError):
    """Raised when an input fails security or path validation."""


def is_ignored_dir(name: str) -> bool:
    """Return True if a directory name should be excluded from workspace scanning."""
    return name in IGNORED_DIRS or name.endswith(".egg-info")


def is_binary_file(path: Path) -> bool:
    """Detect binary files by extension or null-byte presence in the file header."""
    if path.suffix.lower() in BINARY_EXTENSIONS:
        return True
    try:
        with path.open("rb") as handle:
            chunk = handle.read(2048)
        return b"\x00" in chunk
    except OSError:
        return True


def is_zip_symlink(info: zipfile.ZipInfo) -> bool:
    """Detect POSIX symbolic links stored inside a ZIP archive."""
    unix_mode = (info.external_attr >> 16) & 0o170000
    return unix_mode == stat.S_IFLNK


def validate_zip_entry_path(entry_name: str) -> PurePosixPath:
    """Validate and normalize an archive member path, rejecting traversal and unsafe paths."""
    if not entry_name or "\x00" in entry_name:
        raise SecurityValidationError("Archive contains an empty or null-byte path.")

    normalized = entry_name.replace("\\", "/")
    if normalized.startswith("/") or re.match(r"^[A-Za-z]:", normalized):
        raise SecurityValidationError(f"Absolute or drive-qualified archive path rejected: {entry_name}")

    posix_path = PurePosixPath(normalized)
    parts = posix_path.parts
    if not parts:
        raise SecurityValidationError("Archive contains an invalid empty path.")
    for part in parts:
        if part in ("", ".", ".."):
            if part == "..":
                raise SecurityValidationError(f"Path traversal archive entry rejected: {entry_name}")
            if part == "." and len(parts) == 1:
                raise SecurityValidationError("Archive root dot entry rejected.")
        if ":" in part:
            raise SecurityValidationError(f"Unsafe colon character in archive path rejected: {entry_name}")
    return posix_path


def validate_relative_path(workspace_root: Path, relative_path: str) -> Path:
    """Resolve a user-supplied relative path strictly inside workspace_root."""
    if not relative_path or "\x00" in relative_path:
        raise SecurityValidationError("Invalid empty or null-byte file path.")

    cleaned = relative_path.strip().replace("\\", "/")
    if cleaned.startswith("/") or re.match(r"^[A-Za-z]:", cleaned):
        raise SecurityValidationError("Absolute paths are not permitted.")

    parts = [part for part in cleaned.split("/") if part]
    if not parts or any(part in ("..", ".") for part in parts):
        raise SecurityValidationError("Path traversal segments are not permitted.")
    if any(is_ignored_dir(part) for part in parts[:-1]):
        raise SecurityValidationError("Access to ignored internal directories is not permitted.")

    root_resolved = workspace_root.resolve()
    candidate = root_resolved.joinpath(*parts)

    # Check symlink components along the path before resolving
    current = root_resolved
    for part in parts:
        current = current / part
        if current.is_symlink():
            raise SecurityValidationError("Symbolic links cannot be accessed.")

    resolved = candidate.resolve()
    if not resolved.is_relative_to(root_resolved) or resolved == root_resolved:
        raise SecurityValidationError("Requested path escapes the assigned project workspace.")

    return resolved


def validate_github_url(repo_url: str) -> tuple[str, str]:
    """Validate that a repository URL is a public HTTPS github.com repository URL."""
    raw = (repo_url or "").strip()
    if not raw or any(ch.isspace() for ch in raw):
        raise SecurityValidationError("Repository URL must not be empty or contain whitespace.")

    parsed = urlparse(raw)
    if parsed.scheme.lower() != "https":
        raise SecurityValidationError("Only HTTPS GitHub repository URLs are permitted.")
    if parsed.username or parsed.password:
        raise SecurityValidationError("Repository URLs containing embedded credentials are rejected.")
    if parsed.netloc.lower() != "github.com":
        raise SecurityValidationError("Only github.com repositories are permitted.")
    if parsed.query or parsed.fragment:
        raise SecurityValidationError("Repository URL must not contain query parameters or fragments.")

    match = _GITHUB_PATH_RE.match(parsed.path)
    if not match:
        raise SecurityValidationError(
            "Repository URL must follow https://github.com/<owner>/<repository>."
        )

    owner, repo = match.group(1), match.group(2)
    if owner in {".", ".."} or repo in {".", ".."}:
        raise SecurityValidationError("Invalid repository owner or name.")

    normalized_url = f"https://github.com/{owner}/{repo}.git"
    return normalized_url, repo
