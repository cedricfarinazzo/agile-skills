"""Tests for `sprint-shared-file-audit.sh` (beside this file): which paths a Story's text names."""

import pathlib
import subprocess

SCRIPT = pathlib.Path(__file__).resolve().parent / "sprint-shared-file-audit.sh"


def audit(tmp_path, **stories):
    for key, text in stories.items():
        (tmp_path / f"{key}.txt").write_text(text)
    return subprocess.run(["bash", str(SCRIPT), "--text-dir", str(tmp_path), *stories], capture_output=True, text=True)


def test_a_nested_config_file_is_not_the_root_one(tmp_path):
    r = audit(tmp_path, A1="Edit frontend/package.json.", A2="Edit backend/package.json.")
    assert r.returncode == 0, r.stdout


def test_root_config_files_collide(tmp_path):
    r = audit(tmp_path, A1="package.json: add a script", A2="Files: `package.json`")
    assert r.returncode == 1 and "package.json" in r.stdout


def test_any_top_level_folder_counts(tmp_path):
    r = audit(tmp_path, A1="Change inventory/services/sweep.py", A2="Also (inventory/services/sweep.py).")
    assert r.returncode == 1 and "inventory/services/sweep.py" in r.stdout


def test_a_url_is_not_a_path(tmp_path):
    r = audit(tmp_path, A1="See https://example.com/docs/guide.md", A2="See https://example.com/docs/guide.md")
    assert r.returncode == 0, r.stdout
