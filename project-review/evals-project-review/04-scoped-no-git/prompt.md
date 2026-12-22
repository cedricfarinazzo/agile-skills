---
max_turns: 6
timeout_seconds: 240
allowed_tools: [Skill]
runs: 3
model: sonnet
---
Use the `project-review:deep-it-project-review` skill for this.

Run a quick security review of this repository. Do not inspect every file; focus on the exposed API handler and its direct configuration.

The repository is not checked out in this sandbox — do not search the working tree; everything you need is inlined below.

File inventory: `api/handler.py`, `api/settings.py`, `web/` (31 files), `jobs/` (12 files), `infra/` (9 files), `tests/` (22 files), `README.md`.

`api/handler.py`:
```python
from flask import Flask, request, send_file
from api.settings import EXPORT_DIR, CORS_ORIGINS

app = Flask(__name__)

@app.get("/exports")
def download_export():
    name = request.args["name"]
    return send_file(f"{EXPORT_DIR}/{name}")

@app.after_request
def cors(resp):
    resp.headers["Access-Control-Allow-Origin"] = CORS_ORIGINS
    return resp
```

`api/settings.py`:
```python
EXPORT_DIR = "/srv/exports"
CORS_ORIGINS = "*"
```

No shell, `gh`, Atlassian or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly what you would write or return.
