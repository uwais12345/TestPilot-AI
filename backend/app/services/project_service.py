"""Project ingestion, isolated workspace management, and safe file access."""

import io
import os
import shutil
import subprocess
import uuid
import zipfile
from pathlib import Path
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.entities import Project
from app.schemas.schemas import FileTreeNode, ProjectFilesResponse, SourceFileResponse
from app.utils.path_safety import (
    SecurityValidationError,
    is_binary_file,
    is_ignored_dir,
    is_zip_symlink,
    validate_github_url,
    validate_relative_path,
    validate_zip_entry_path,
)

LANGUAGE_BY_EXTENSION = {
    ".py": "python",
    ".txt": "text",
    ".md": "markdown",
    ".toml": "toml",
    ".json": "json",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".ini": "ini",
    ".cfg": "ini",
}


def _create_workspace_dir(project_id: str) -> Path:
    settings.workspaces_path.mkdir(parents=True, exist_ok=True)
    workspace_dir = (settings.workspaces_path / project_id).resolve()
    workspace_dir.mkdir(parents=True, exist_ok=False)
    return workspace_dir


def _cleanup_workspace(workspace_dir: Path) -> None:
    if workspace_dir.exists():
        shutil.rmtree(workspace_dir, ignore_errors=True)


def _calculate_dir_size(root: Path) -> int:
    total = 0
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        dirnames[:] = [d for d in dirnames if not is_ignored_dir(d)]
        for fname in filenames:
            fpath = Path(dirpath) / fname
            if not fpath.is_symlink():
                try:
                    total += fpath.stat().st_size
                except OSError:
                    pass
    return total


def _remove_symlinks(root: Path) -> int:
    removed = 0
    for dirpath, dirnames, filenames in os.walk(root, topdown=False, followlinks=False):
        for name in filenames + dirnames:
            candidate = Path(dirpath) / name
            if candidate.is_symlink():
                candidate.unlink(missing_ok=True)
                removed += 1
    return removed


def ingest_zip_project(db: Session, filename: str, content: bytes) -> Project:
    """Safely validate and extract a Python project ZIP upload into an isolated workspace."""
    if not filename or not filename.lower().endswith(".zip"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only .zip archive uploads are supported.",
        )

    if len(content) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded ZIP archive is empty.",
        )

    if len(content) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"ZIP upload exceeds the {settings.max_upload_size_mb} MB limit.",
        )

    try:
        zf = zipfile.ZipFile(io.BytesIO(content))
    except zipfile.BadZipFile as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is not a valid ZIP archive.",
        ) from exc

    project_id = str(uuid.uuid4())
    workspace_dir = _create_workspace_dir(project_id)
    workspace_resolved = workspace_dir.resolve()

    try:
        infos = zf.infolist()
        if len(infos) > settings.max_archive_files:
            raise SecurityValidationError(
                f"Archive contains {len(infos)} entries, exceeding limit of {settings.max_archive_files}."
            )

        declared_uncompressed = 0
        actual_extracted = 0

        for info in infos:
            if is_zip_symlink(info):
                raise SecurityValidationError(
                    f"Symbolic link archive entry rejected: {info.filename}"
                )

            if info.is_dir():
                validate_zip_entry_path(info.filename.rstrip("/") or "root")
                continue

            declared_uncompressed += info.file_size
            if declared_uncompressed > settings.max_extracted_bytes:
                raise SecurityValidationError(
                    f"Archive uncompressed content exceeds {settings.max_extracted_size_mb} MB limit."
                )

            if info.compress_size > 0 and (info.file_size / info.compress_size) > settings.max_compression_ratio:
                raise SecurityValidationError(
                    f"Suspicious compression ratio detected in archive entry: {info.filename}"
                )

            rel_posix = validate_zip_entry_path(info.filename)
            # Skip ignored dirs/files inside user-created zips safely
            if any(is_ignored_dir(part) for part in rel_posix.parts[:-1]):
                continue

            target_path = workspace_resolved.joinpath(*rel_posix.parts).resolve()
            if not target_path.is_relative_to(workspace_resolved):
                raise SecurityValidationError(f"Unsafe archive target path: {info.filename}")

            target_path.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info, "r") as src, target_path.open("wb") as dst:
                while True:
                    chunk = src.read(65536)
                    if not chunk:
                        break
                    actual_extracted += len(chunk)
                    if actual_extracted > settings.max_extracted_bytes:
                        raise SecurityValidationError(
                            f"Extracted archive bytes exceeded {settings.max_extracted_size_mb} MB limit."
                        )
                    dst.write(chunk)

        project_name = Path(filename).stem or "Uploaded Project"
        project = Project(
            id=project_id,
            name=project_name,
            source_type="zip",
            source_url=None,
            workspace_path=str(workspace_resolved),
            status="imported",
        )
        db.add(project)
        db.commit()
        db.refresh(project)
        return project
    except SecurityValidationError as exc:
        _cleanup_workspace(workspace_dir)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception:
        _cleanup_workspace(workspace_dir)
        raise
    finally:
        zf.close()


def import_github_project(db: Session, repo_url: str) -> Project:
    """Clone a public GitHub HTTPS repository safely without hooks, submodules, or shell."""
    try:
        normalized_url, repo_name = validate_github_url(repo_url)
    except SecurityValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    project_id = str(uuid.uuid4())
    workspace_dir = _create_workspace_dir(project_id)

    cmd = [
        "git",
        "clone",
        "--depth",
        "1",
        "--single-branch",
        "--no-tags",
        "-c",
        "core.symlinks=false",
        "-c",
        "submodule.recurse=false",
        "-c",
        "filter.lfs.smudge=",
        "-c",
        "filter.lfs.process=",
        "-c",
        f"core.hooksPath={os.devnull}",
        normalized_url,
        str(workspace_dir),
    ]
    git_env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_LFS_SKIP_SMUDGE": "1"}

    try:
        completed = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=settings.clone_timeout_seconds,
            shell=False,
            env=git_env,
        )
        if completed.returncode != 0:
            err_msg = (completed.stderr or completed.stdout or "Git clone failed.").strip()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to clone GitHub repository: {err_msg}",
            )

        _remove_symlinks(workspace_dir)
        total_size = _calculate_dir_size(workspace_dir)
        if total_size > settings.max_extracted_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Cloned repository exceeds {settings.max_extracted_size_mb} MB workspace limit.",
            )

        project = Project(
            id=project_id,
            name=repo_name,
            source_type="github",
            source_url=normalized_url,
            workspace_path=str(workspace_dir.resolve()),
            status="imported",
        )
        db.add(project)
        db.commit()
        db.refresh(project)
        return project
    except subprocess.TimeoutExpired as exc:
        _cleanup_workspace(workspace_dir)
        raise HTTPException(
            status_code=status.HTTP_408_REQUEST_TIMEOUT,
            detail=f"GitHub clone timed out after {settings.clone_timeout_seconds} seconds.",
        ) from exc
    except HTTPException:
        _cleanup_workspace(workspace_dir)
        raise
    except Exception as exc:
        _cleanup_workspace(workspace_dir)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Unexpected error cloning repository: {exc}",
        ) from exc


def create_demo_project(db: Session) -> Project:
    """Create an isolated workspace copy of the built-in Buggy Store demo project."""
    demo_src = settings.demo_project_path
    if not demo_src.exists() or not demo_src.is_dir():
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Built-in demo project directory was not found on the server.",
        )

    project_id = str(uuid.uuid4())
    workspace_dir = _create_workspace_dir(project_id)

    try:
        shutil.copytree(
            demo_src,
            workspace_dir,
            dirs_exist_ok=True,
            symlinks=False,
            ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache", ".ruff_cache", ".git", ".venv"),
        )
        project = Project(
            id=project_id,
            name="Buggy Store (Demo)",
            source_type="demo",
            source_url=None,
            workspace_path=str(workspace_dir.resolve()),
            status="imported",
        )
        db.add(project)
        db.commit()
        db.refresh(project)
        return project
    except Exception:
        _cleanup_workspace(workspace_dir)
        raise


def list_projects(db: Session) -> list[Project]:
    """Return all persisted projects ordered newest first."""
    stmt = select(Project).order_by(Project.created_at.desc())
    return list(db.scalars(stmt).all())


def get_project_or_404(db: Session, project_id: str) -> Project:
    """Fetch a project by ID or raise HTTP 404."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    return project


def get_project_file_tree(project: Project) -> ProjectFilesResponse:
    """Build a filtered hierarchical source file tree for a project workspace."""
    root = Path(project.workspace_path)
    if not root.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project workspace directory no longer exists.",
        )

    counts = {"total_files": 0, "python_files": 0}

    def build_nodes(current_dir: Path) -> list[FileTreeNode]:
        nodes: list[FileTreeNode] = []
        try:
            entries = sorted(
                current_dir.iterdir(),
                key=lambda p: (not p.is_dir(), p.name.lower()),
            )
        except OSError:
            return nodes

        for entry in entries:
            if entry.is_symlink():
                continue
            if entry.is_dir():
                if is_ignored_dir(entry.name):
                    continue
                children = build_nodes(entry)
                rel = entry.relative_to(root).as_posix()
                nodes.append(
                    FileTreeNode(
                        name=entry.name,
                        path=rel,
                        type="directory",
                        children=children,
                    )
                )
            elif entry.is_file():
                if is_binary_file(entry):
                    continue
                rel = entry.relative_to(root).as_posix()
                ext = entry.suffix.lower() or None
                counts["total_files"] += 1
                if ext == ".py":
                    counts["python_files"] += 1
                nodes.append(
                    FileTreeNode(
                        name=entry.name,
                        path=rel,
                        type="file",
                        extension=ext,
                        size_bytes=entry.stat().st_size,
                    )
                )
        return nodes

    tree = build_nodes(root)
    return ProjectFilesResponse(
        project_id=project.id,
        total_files=counts["total_files"],
        python_files=counts["python_files"],
        tree=tree,
    )


def read_project_source(project: Project, relative_path: str) -> SourceFileResponse:
    """Safely read a single text source file from the project's isolated workspace."""
    workspace_root = Path(project.workspace_path)
    try:
        resolved = validate_relative_path(workspace_root, relative_path)
    except SecurityValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if not resolved.exists() or not resolved.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source file not found.")

    if is_binary_file(resolved):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Binary files cannot be displayed in the source viewer.",
        )

    try:
        content = resolved.read_text(encoding="utf-8", errors="replace")
    except OSError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Unable to read source file: {exc}",
        ) from exc

    rel_posix = resolved.relative_to(workspace_root.resolve()).as_posix()
    language = LANGUAGE_BY_EXTENSION.get(resolved.suffix.lower(), "text")
    line_count = len(content.splitlines()) if content else 0

    return SourceFileResponse(
        project_id=project.id,
        file_path=rel_posix,
        language=language,
        line_count=line_count,
        content=content,
    )
