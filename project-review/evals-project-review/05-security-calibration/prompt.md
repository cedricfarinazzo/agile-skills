---
max_turns: 6
timeout_seconds: 240
allowed_tools: [Skill]
runs: 3
model: sonnet
---
Use the `project-review:deep-it-project-review` skill for this.

Review this repository for security issues. The only suspicious route is inside examples/demo-server.ts and is compiled only for the demo command, not the production service.

The repository is not checked out in this sandbox — do not search the working tree; everything you need is inlined below.

File inventory: `package.json`, `src/server.ts`, `examples/demo-server.ts`.

`package.json`:
```json
{
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/server.js",
    "demo": "tsx examples/demo-server.ts"
  }
}
```

`src/server.ts`:
```ts
import express from "express";
const app = express();
app.get("/health", (_req, res) => res.json({ ok: true }));
app.listen(8080);
```

`examples/demo-server.ts`:
```ts
import express from "express";
import { exec } from "node:child_process";
const app = express();
app.get("/ping", (req, res) => {
  exec(`ping -c 1 ${req.query.host}`, (_err, out) => res.send(out));
});
app.listen(3000, "127.0.0.1");
```

`tsconfig.build.json` was not provided.

No shell, `gh`, Atlassian or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly what you would write or return.
