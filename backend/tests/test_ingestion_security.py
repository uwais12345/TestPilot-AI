"""Tests for project ingestion, security hardening, and safe source access."""

import io
import stat
import zipfile
from pathlib import Path

from app.config import settings
from app.utils.path_safety import SecurityValidationError, validate_github_url


def _make_zip_bytes(entries: dict[str, bytes | str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, content in entries.items():
            zf.writestr(name, content)
    return buf.getvalue()


def test_health_endpoint(test_client):
    client, _, _ = test_client
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["phase"] in {"1", "2", "3", "4"}


def test_valid_zip_ingestion_and_file_tree(test_client):
    client, workspaces_dir, _ = test_client
    zip_bytes = _make_zip_bytes(
        {
            "app/main.py": "def hello(name: str) -> str:\n    return f'hi {name}'\n",
            "requirements.txt": "fastapi==0.115.6\n",
            "__pycache__/cached.pyc": b"\x00\x01\x02",
            "image.png": b"\x89PNG\r\n\x1a\n\x00\x00",
        }
    )

    resp = client.post(
        "/api/projects/upload",
        files={"file": ("sample_app.zip", zip_bytes, "application/zip")},
    )
    assert resp.status_code == 201
    proj = resp.json()
    assert proj["name"] == "sample_app"
    assert proj["source_type"] == "zip"
    assert (workspaces_dir / proj["id"] / "app" / "main.py").exists()

    tree_resp = client.get(f"/api/projects/{proj['id']}/files")
    assert tree_resp.status_code == 200
    tree_data = tree_resp.json()
    # __pycache__ and binary image.png must be ignored
    assert tree_data["python_files"] == 1
    assert tree_data["total_files"] == 2

    src_resp = client.get(f"/api/projects/{proj['id']}/source", params={"path": "app/main.py"})
    assert src_resp.status_code == 200
    assert "def hello" in src_resp.json()["content"]


def test_reject_unsafe_zip_paths_and_symlinks(test_client):
    client, _, _ = test_client

    # 1. Path traversal entry
    traversal_zip = _make_zip_bytes({"../outside.py": "print('evil')"})
    resp = client.post(
        "/api/projects/upload",
        files={"file": ("evil.zip", traversal_zip, "application/zip")},
    )
    assert resp.status_code == 400
    assert "traversal" in resp.json()["detail"].lower()

    # 2. Absolute / Windows drive path
    abs_zip = _make_zip_bytes({"C:/Windows/evil.py": "print('evil')"})
    resp_abs = client.post(
        "/api/projects/upload",
        files={"file": ("abs.zip", abs_zip, "application/zip")},
    )
    assert resp_abs.status_code == 400

    # 3. Symlink entry
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        info = zipfile.ZipInfo("link.py")
        info.create_system = 3  # Unix
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        zf.writestr(info, "/etc/passwd")
    resp_link = client.post(
        "/api/projects/upload",
        files={"file": ("symlink.zip", buf.getvalue(), "application/zip")},
    )
    assert resp_link.status_code == 400
    assert "symbolic link" in resp_link.json()["detail"].lower()


def test_reject_zip_bomb_exceeding_limits(test_client, monkeypatch):
    client, _, _ = test_client
    monkeypatch.setattr(settings, "max_extracted_size_mb", 1)
    monkeypatch.setattr(settings, "max_compression_ratio", 500)

    # 1.5 MB of zeros compresses tightly but exceeds 1 MB extracted limit
    huge_payload = b"a" * (1500 * 1024)
    bomb_zip = _make_zip_bytes({"big.py": huge_payload})
    resp = client.post(
        "/api/projects/upload",
        files={"file": ("bomb.zip", bomb_zip, "application/zip")},
    )
    assert resp.status_code == 400
    assert "limit" in resp.json()["detail"].lower()


def test_github_url_validation_rejects_unsafe_urls(test_client):
    client, _, _ = test_client

    invalid_urls = [
        "http://github.com/octocat/Hello-World",
        "file:///C:/Users/repo",
        "git@github.com:octocat/Hello-World.git",
        "https://user:token@github.com/octocat/Hello-World",
        "https://gitlab.com/octocat/Hello-World",
        "https://github.com/octocat/Hello-World?foo=bar",
        "https://github.com/octocat",
        "C:\\local\\repo",
    ]
    for bad_url in invalid_urls:
        try:
            validate_github_url(bad_url)
            raise AssertionError(f"Expected rejection for {bad_url}")
        except SecurityValidationError:
            pass

        resp = client.post("/api/projects/import", json={"repo_url": bad_url})
        assert resp.status_code == 400

    normalized, repo_name = validate_github_url("https://github.com/octocat/Hello-World")
    assert normalized == "https://github.com/octocat/Hello-World.git"
    assert repo_name == "Hello-World"


def test_source_path_traversal_prevention(test_client):
    client, _, _ = test_client
    demo_resp = client.post("/api/projects/demo")
    assert demo_resp.status_code == 201
    proj_id = demo_resp.json()["id"]

    for bad_path in [
        "../config.py",
        "..\\..\\Windows\\win.ini",
        "/etc/passwd",
        "C:\\Windows\\System32\\drivers\\etc\\hosts",
        ".git/config",
    ]:
        resp = client.get(f"/api/projects/{proj_id}/source", params={"path": bad_path})
        assert resp.status_code == 400


def test_project_rename_delete_and_demo_reuse(test_client):
    client, workspaces_dir, _ = test_client
    first = client.post("/api/projects/demo").json()
    reused = client.post("/api/projects/demo", params={"reuse_existing": "true"}).json()
    assert reused["id"] == first["id"]

    independent = client.post("/api/projects/demo", params={"reuse_existing": "false"}).json()
    assert independent["id"] != first["id"]

    bad_rename = client.patch(f"/api/projects/{first['id']}", json={"name": "   "})
    assert bad_rename.status_code == 422

    renamed = client.patch(f"/api/projects/{first['id']}", json={"name": "Demo Primary Session"})
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Demo Primary Session"

    workspace_path = workspaces_dir / first["id"]
    assert workspace_path.exists()

    deleted = client.delete(f"/api/projects/{first['id']}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert not workspace_path.exists()

    missing = client.get(f"/api/projects/{first['id']}/files")
    assert missing.status_code == 404
