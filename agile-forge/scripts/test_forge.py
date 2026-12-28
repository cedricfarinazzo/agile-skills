"""agile-forge against a local server that answers like Forgejo's API."""

import json
import os
import pathlib
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

FORGE = pathlib.Path(__file__).parents[1] / "bin/agile-forge"
HEAD, OLD = "a" * 40, "b" * 40


def pr(n=7, **over):
    p = {"number": n, "title": "Add cart", "body": "text", "state": "open", "merged": False, "draft": False, "mergeable": True,
         "html_url": f"https://forge.example.com/o/r/pulls/{n}", "user": {"login": "dev"}, "labels": [{"name": "keep", "id": 1}],
         "head": {"ref": "feat", "sha": HEAD, "repo": {"full_name": "o/r"}}, "base": {"ref": "main"},
         "created_at": "2026-01-01T00:00:00Z", "updated_at": "2026-01-01T00:00:00Z", "merged_at": None, "merge_commit_sha": None}
    return {**p, **over}


class Server:
    def __init__(self):
        self.answers, self.seen, self.cap = {}, [], 50
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def handle_any(self):
                size = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(size)) if size else None
                path, _, query = self.path.removeprefix("/api/v1").partition("?")
                outer.seen.append((self.command, path, body, self.headers.get("Authorization")))
                got = outer.answers.get((self.command, path), (404, {"message": "not found"}))
                if isinstance(got, list) and got and isinstance(got[0], tuple):
                    got = got.pop(0) if len(got) > 1 else got[0]
                code, value = got if isinstance(got, tuple) else (200, got)
                extra = {}
                if code == 302:
                    extra["Location"], value = value, None
                if isinstance(value, list):
                    args = dict(x.split("=") for x in query.split("&") if "=" in x)
                    size, page = min(int(args.get("limit", outer.cap)), outer.cap), int(args.get("page", 1))
                    extra["X-Total-Count"] = str(len(value))
                    value = value[(page - 1) * size:page * size]
                data = value.encode() if isinstance(value, str) else json.dumps(value).encode() if value is not None else b""
                self.send_response(code)
                for k, v in extra.items():
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            do_GET = do_POST = do_PATCH = do_DELETE = handle_any

        self.http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.http.server_port}"
        threading.Thread(target=self.http.serve_forever, args=(0.01,), daemon=True).start()

    def get(self, path, value):
        self.answers[("GET", "/repos/o/r/" + path)] = value

    def on(self, method, path, value):
        self.answers[(method, "/repos/o/r/" + path)] = value

    def writes(self):
        return [(m, p.removeprefix("/repos/o/r/"), b) for m, p, b, _ in self.seen if m != "GET"]


@pytest.fixture
def s(tmp_path):
    server = Server()
    server.dir = tmp_path
    subprocess.run(["git", "init", "-q", "-b", "feat", str(tmp_path)], check=True)
    subprocess.run(["git", "-C", str(tmp_path), "remote", "add", "origin", "git@127.0.0.1:o/r.git"], check=True)
    yield server
    server.http.shutdown()


def forge(s, *args, env=None, stdin=None):
    e = {**os.environ, "FORGE_URL": s.url, "FORGE_TOKEN": "tok-secret", "FORGE_RETRY_SECONDS": "0", **(env or {})}
    r = subprocess.run([str(FORGE), *args], cwd=s.dir, env=e, input=stdin, capture_output=True, text=True, timeout=30)
    assert "tok-secret" not in r.stdout + r.stderr
    return r


def out(r):
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


# ── which server ──


@pytest.mark.parametrize("remote, host", [
    ("git@127.0.0.1:o/r.git", "forgejo"), ("ssh://git@127.0.0.1:2222/o/r.git", "forgejo"), ("http://127.0.0.1:3000/o/r", "forgejo"),
    ("git@github.com:o/r.git", "github"), ("https://127.0.0.1.example.com/o/r", "github")])
def test_host_follows_origin(s, remote, host):
    subprocess.run(["git", "-C", str(s.dir), "remote", "set-url", "origin", remote], check=True)
    assert forge(s, "host").stdout.strip() == host


def test_elsewhere_runs_gh_with_the_same_arguments(s, tmp_path_factory):
    bin_dir = tmp_path_factory.mktemp("bin")
    (bin_dir / "gh").write_text('#!/bin/sh\nprintf "%s|" "$@"\nexit 3\n')
    (bin_dir / "gh").chmod(0o755)
    subprocess.run(["git", "-C", str(s.dir), "remote", "set-url", "origin", "git@github.com:o/r.git"], check=True)
    r = forge(s, "pr", "view", "7", "--json", "a b", env={"PATH": f"{bin_dir}:{os.environ['PATH']}"})
    assert (r.stdout, r.returncode, s.seen) == ("pr|view|7|--json|a b|", 3, [])


# ── the token ──


def test_token_is_required_and_never_sent_in_clear_or_across_a_redirect(s):
    assert "FORGE_TOKEN is not set" in forge(s, "pr", "list", env={"FORGE_TOKEN": ""}).stderr
    subprocess.run(["git", "-C", str(s.dir), "remote", "set-url", "origin", "git@forge.example.com:o/r.git"], check=True)
    assert "https" in forge(s, "pr", "list", env={"FORGE_URL": "http://forge.example.com"}).stderr
    subprocess.run(["git", "-C", str(s.dir), "remote", "set-url", "origin", "git@127.0.0.1:o/r.git"], check=True)
    s.get("pulls/7", (302, f"{s.url}/elsewhere"))
    assert forge(s, "pr", "view", "7").returncode == 1
    assert [p for _, p, _, _ in s.seen] == ["/repos/o/r/pulls/7"]


# ── reads ──


def test_pr_view_fields(s):
    s.get("pulls/7", pr(merged=True, state="closed", merge_commit_sha=OLD))
    got = out(forge(s, "pr", "view", "7", "--json", "number,state,headRefOid,labels,mergeCommit"))
    assert got == {"number": 7, "state": "MERGED", "headRefOid": HEAD, "labels": [{"name": "keep", "color": "", "description": ""}], "mergeCommit": {"oid": OLD}}
    assert forge(s, "pr", "view", "7", "--json", "state", "-q", ".state").stdout == "MERGED\n"


def test_unknown_field_option_and_command_are_errors(s):
    s.get("pulls/7", pr())
    for args, word in ((["pr", "view", "7", "--json", "nope"], "nope"), (["pr", "list", "--search", "x"], "--search"), (["release", "list"], "release list")):
        r = forge(s, *args)
        assert r.returncode == 2 and word in r.stderr


def test_every_file_is_listed_when_the_server_caps_its_pages(s):
    s.cap = 10
    s.get("pulls/7", pr())
    s.get("pulls/7/files", [{"filename": f"f{i}", "status": "deleted" if i == 0 else "changed", "additions": 1, "deletions": 0} for i in range(73)])
    assert len(forge(s, "pr", "diff", "7", "--name-only").stdout.split()) == 73
    r = forge(s, "api", "--paginate", "repos/{owner}/{repo}/pulls/7/files", "--jq", '.[] | select(.status != "removed") | .filename')
    assert len(r.stdout.split()) == 72


def test_pr_list_filters(s):
    s.get("pulls", [pr(1), pr(2, head={"ref": "x", "sha": OLD}), pr(3, state="closed", merged=True)])
    assert out(forge(s, "pr", "list", "--head", "x", "--json", "number")) == [{"number": 2}]
    assert out(forge(s, "pr", "list", "--state", "merged", "--json", "number")) == [{"number": 3}]


@pytest.mark.parametrize("review, want", [
    ({"state": "APPROVED", "commit_id": HEAD}, "APPROVED"), ({"state": "APPROVED", "commit_id": OLD}, "REVIEW_REQUIRED"),
    ({"state": "APPROVED", "commit_id": HEAD, "stale": True}, "REVIEW_REQUIRED"), ({"state": "APPROVED", "commit_id": HEAD, "dismissed": True}, "REVIEW_REQUIRED"),
    ({"state": "REQUEST_CHANGES", "commit_id": OLD}, "CHANGES_REQUESTED")])
def test_an_approval_counts_only_on_the_current_head(s, review, want):
    s.get("pulls/7", pr())
    s.get("pulls/7/reviews", [{"id": 1, "user": {"login": "lead"}, **review}])
    assert out(forge(s, "pr", "view", "7", "--json", "reviewDecision")) == {"reviewDecision": want}


def test_rollup_keeps_the_latest_status_of_each_check(s):
    s.get("pulls/7", pr())
    s.get(f"commits/{HEAD}/statuses", [{"context": "ci / a", "status": "success"}, {"context": "ci / a", "status": "failure"}, {"context": "ci / b", "status": "pending"}])
    got = out(forge(s, "pr", "view", "7", "--json", "statusCheckRollup"))["statusCheckRollup"]
    assert [(c["name"], c["status"], c["conclusion"]) for c in got] == [("ci / a", "COMPLETED", "SUCCESS"), ("ci / b", "IN_PROGRESS", "")]
    assert forge(s, "pr", "checks", "7").returncode == 8


def test_a_comparison_without_a_file_list_is_an_error(s):
    api = ["api", f"repos/{{owner}}/{{repo}}/compare/{OLD}...{HEAD}", "--jq", "{status, files: [.files[].filename]}"]
    s.get(f"compare/{HEAD}...{OLD}", {"total_commits": 0})
    s.get(f"compare/{OLD}...{HEAD}", {"total_commits": 2, "files": [{"filename": "a"}]})
    assert out(forge(s, *api)) == {"status": "ahead", "files": ["a"]}
    s.get(f"compare/{OLD}...{HEAD}", {"total_commits": 2, "files": None})
    assert forge(s, *api).returncode == 1
    s.get(f"compare/{OLD}...{HEAD}", {"total_commits": 0})
    assert out(forge(s, *api)) == {"status": "identical", "files": []}


# ── runs ──

RUN = {"id": 9, "index_in_repo": 3, "commit_sha": HEAD, "prettyref": "#7", "workflow_id": "ci.yml", "title": "t", "event": "pull_request", "created": "", "updated": "", "html_url": "u"}


def test_runs(s):
    s.get("pulls", [pr()])
    s.get("actions/runs", {"workflow_runs": [{**RUN, "status": "failure"}, {**RUN, "id": 8, "prettyref": "main", "status": "waiting"}]})
    s.get("actions/runs/9", {**RUN, "status": "failure"})
    s.get("actions/runs/9/jobs", [{"id": 1, "name": "a", "status": "failure", "attempt": 1}, {"id": 2, "name": "a", "status": "success", "attempt": 2}, {"id": 3, "name": "b", "status": "failure"}])
    s.get("actions/jobs/3/logs", "boom\n")
    assert out(forge(s, "run", "list", "--branch", "feat", "--json", "databaseId,status,conclusion")) == [{"databaseId": 9, "status": "completed", "conclusion": "failure"}]
    assert [j["conclusion"] for j in out(forge(s, "run", "view", "9", "--json", "jobs"))["jobs"]] == ["success", "failure"]
    assert forge(s, "run", "view", "9", "--log-failed").stdout == "b\tboom\n"
    assert forge(s, "run", "watch", "9", "--exit-status", "--interval", "0").returncode == 1
    s.on("POST", "actions/jobs/3/rerun", None)
    assert forge(s, "run", "rerun", "9", "--failed").returncode == 0
    assert s.writes() == [("POST", "actions/jobs/3/rerun", None)]


def test_watch_waits_for_the_end(s):
    s.get("actions/runs/9", [(200, {**RUN, "status": "running"}), (500, {}), (200, {**RUN, "status": "success"})])
    assert forge(s, "run", "watch", "9", "--exit-status", "--interval", "0").returncode == 0
    assert len(s.seen) == 3


# ── writes ──


def test_create_edit_comment_review(s):
    # labels of a person's repository: there is no organization to ask
    s.get("labels", [{"name": "x", "id": 5}, {"name": "keep", "id": 1}])
    s.get("pulls/7", pr())
    for method, path in (("POST", "pulls"), ("PATCH", "pulls/7"), ("POST", "issues/7/labels"), ("DELETE", "issues/7/labels/1"), ("POST", "issues/7/comments"), ("POST", "pulls/7/reviews")):
        s.on(method, path, pr())
    assert forge(s, "pr", "create", "--base", "main", "--title", "T", "--body-file", "-", "--draft", stdin="B").stdout.strip().endswith("/pulls/7")
    forge(s, "pr", "edit", "7", "--add-label", "x", "--remove-label", "keep", "--body", "N")
    forge(s, "pr", "comment", "7", "--body", "hi")
    forge(s, "pr", "review", "7", "--request-changes", "--body", "no")
    assert s.writes() == [
        ("POST", "pulls", {"title": "WIP: T", "body": "B", "head": "feat", "base": "main"}), ("PATCH", "pulls/7", {"body": "N"}),
        ("POST", "issues/7/labels", {"labels": [5]}), ("DELETE", "issues/7/labels/1", None), ("POST", "issues/7/comments", {"body": "hi"}),
        ("POST", "pulls/7/reviews", {"event": "REQUEST_CHANGES", "body": "no", "commit_id": HEAD})]


def test_merge_pins_the_head(s):
    s.get("pulls/7", pr())
    r = forge(s, "pr", "merge", "7", "--squash", "--match-head-commit", OLD)
    assert r.returncode == 1 and "not merged" in r.stderr and s.writes() == []


def test_merge_retries_while_the_server_computes_then_checks_the_result(s):
    s.get("pulls/7", [(200, pr()), (200, pr(merged=True))])
    s.on("POST", "pulls/7/merge", [(405, {"message": "try later"}), (200, None)])
    r = forge(s, "pr", "merge", "7", "--squash", "--match-head-commit", HEAD)
    assert r.returncode == 0, r.stderr
    assert s.writes()[-1][2] == {"Do": "squash", "head_commit_id": HEAD, "delete_branch_after_merge": False, "MergeTitleField": "Add cart (#7)"}


@pytest.mark.parametrize(
    ("option", "setting", "head_repo", "deleted"),
    [
        ([], True, "o/r", True),
        ([], False, "o/r", False),
        (["--delete-branch"], False, "o/r", True),
        ([], True, "fork/r", False),
        ([], True, None, False),
    ],
    ids=["setting", "no-setting", "option", "branch-of-a-fork", "fork-is-gone"],
)
def test_merge_deletes_the_branch_as_the_repository_is_set(s, option, setting, head_repo, deleted):
    open_pr = pr(head={"ref": "feat", "sha": HEAD, "repo": head_repo and {"full_name": head_repo}},
                 base={"ref": "main", "repo": {"full_name": "o/r", "default_delete_branch_after_merge": setting}})
    s.get("pulls/7", [(200, open_pr), (200, {**open_pr, "merged": True})])
    s.on("POST", "pulls/7/merge", (200, None))
    r = forge(s, "pr", "merge", "7", "--squash", *option)
    assert r.returncode == 0, r.stderr
    assert s.writes()[-1][2]["delete_branch_after_merge"] is deleted


@pytest.mark.parametrize("code", [405, 409])
def test_a_refused_merge_is_a_failure(s, code):
    s.get("pulls/7", pr())
    s.on("POST", "pulls/7/merge", (code, {"message": "refused"}))
    r = forge(s, "pr", "merge", "7", "--squash")
    assert r.returncode == 1 and "refused" in r.stderr


def test_api_writes_comments_only(s):
    s.on("POST", "issues/7/comments", {"id": 1})
    assert out(forge(s, "api", "repos/{owner}/{repo}/issues/7/comments", "-f", "body=hi")) == {"id": 1}
    for path in ("pulls/7/merge", "contents/a", "branches", "pulls/7/update"):
        assert forge(s, "api", "-X", "POST", f"repos/o/r/{path}").returncode == 2
    assert len(s.writes()) == 1


@pytest.mark.parametrize("path", ["repos/o/r#/issues/1/comments", "repos/o/r%23/issues/1/comments", "repos/../r/issues/1/comments", "repos/o/r/issues/1/comments?x=1", "repos/o/r/issues/1/comments\n", "repos/o/r\\/issues/1/comments"])
def test_api_refuses_a_path_the_server_would_read_otherwise(s, path):
    for method in ("POST", "DELETE"):
        assert forge(s, "api", "-X", method, path).returncode == 2
    assert s.seen == []


def test_api_methods_are_held_per_endpoint(s):
    assert forge(s, "api", "-X", "DELETE", "repos/o/r/pulls/7/reviews").returncode == 2
    assert forge(s, "api", "-X", "PATCH", "repos/o/r/issues/7/comments").returncode == 2
    assert forge(s, "-R", "../x", "pr", "list").returncode != 0
    assert s.seen == []
