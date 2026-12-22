#!/usr/bin/env python3
"""The cross-file rules CLAUDE.md states, checked from the files. Exit 1 with one line per breach.

Usage: check-invariants.py [--base <ref>]   (--base also checks no trigger phrase was dropped since <ref>)
"""

import argparse
import pathlib
import re
import subprocess
import sys

AGENT_FIELDS = ("name", "description", "model", "effort", "tools")
SKILL_FIELDS = {"name", "description", "user-invocable"}
DISPATCH = re.compile(r"agile-(?:execution|merge-review|sprint-drain):([a-z][a-z-]*)")
REFERENCE = re.compile(r"\$\{CLAUDE_PLUGIN_ROOT\}/([\w./-]+)")


def section(text, heading):
    """The text of a `##` section, its heading left out; None when the file has none."""
    m = re.search(rf"^## {re.escape(heading)}[^\n]*\n(.*?)(?=^## |\Z)", text, re.M | re.S)
    return m and m.group(1).strip()


def frontmatter(text):
    parts = text.split("---\n", 2)
    return dict(re.findall(r"^([\w-]+):\s*(.*)$", parts[1], re.M)) if len(parts) == 3 else {}


def triggers(text):
    m = re.search(r"Triggers: ([^\"\n]*?)\.(?:\s|\"|$)", frontmatter(text).get("description", ""))
    return {t.strip().lower() for t in m.group(1).split(",")} if m else set()


def identical(name, copies, least):
    if len(copies) < least:
        return [f"{name}: {len(copies)} copies, expected at least {least}"]
    return [f"{name}: copies differ in {', '.join(sorted(copies))}"] if len(set(copies.values())) > 1 else []


def check(root, base=None):
    root = pathlib.Path(root)
    skills = {p: p.read_text() for p in sorted(root.glob("*/skills/*/SKILL.md"))}
    refs = {p: p.read_text() for p in sorted(root.glob("*/skills/*/references/*.md"))}
    agents = {p: p.read_text() for p in sorted(root.glob("*/agents/*.md"))}
    rel = lambda p: str(p.relative_to(root))
    out = []

    # an agent nothing dispatches, or a dispatch of an agent that does not exist
    named = {n for t in [*skills.values(), *refs.values()] for n in DISPATCH.findall(t)} - {p.parent.name for p in skills}
    files = {p.stem for p in agents}
    out += [f"{n}: dispatched by a skill, but no agents/{n}.md" for n in sorted(named - files)]
    out += [f"{n}: an agent file no skill dispatches" for n in sorted(files - named)]

    for p, t in agents.items():
        fm = frontmatter(t)
        out += [f"{rel(p)}: missing {f}" for f in AGENT_FIELDS if not fm.get(f)]
        if fm.get("name") != p.stem:
            out.append(f"{rel(p)}: name is not the file name")
    for p, t in skills.items():
        fm = frontmatter(t)
        if fm.get("name") != p.parent.name:
            out.append(f"{rel(p)}: name is not the folder name")
        out += [f"{rel(p)}: unknown frontmatter field {f}" for f in sorted(set(fm) - SKILL_FIELDS)]

    # text kept in several files because no include exists
    out += identical("confluence-structure.md", {rel(p): t for p, t in refs.items() if p.name == "confluence-structure.md"}, 3)
    for heading, least in (("Waiting on CI", 4), ("Work discovered mid-phase", 4)):
        found = {rel(p): section(t, heading) for p, t in {**skills, **refs}.items()}
        out += identical(heading, {k: v for k, v in found.items() if v}, least)
    bullets = {}
    for p, t in agents.items():
        for line in (t.split("**Receipt contract:**")[-1]).splitlines():
            if line.startswith("- "):
                bullets.setdefault(line[:24], {})[rel(p)] = line
    for start, copies in bullets.items():
        out += identical(f"receipt contract '{start}'", copies, 1)
    readme = root / "agile-planning/README.md"
    tree = re.compile(r"^```\n📁 \[Project Name\].*?^```", re.M | re.S)
    trees = {rel(p): m.group(0) for p in [readme, *[r for r in refs if r.name == "confluence-structure.md"]] if p.exists() and (m := tree.search(p.read_text()))}
    out += identical("Confluence tree", trees, 1) if trees else []

    copies = {rel(p): p.read_text() for p in (root / "agile-forge/bin/agile-forge", root / "agile-mods/scripts/agile-forge") if p.exists()}
    out += identical("forge", copies, 2) if copies else []
    forge = {rel(p): m.group(0) for p, t in skills.items() if (m := re.search(r"^\*\*On a Forgejo or Gitea repository\*\*.*$", t, re.M))}
    out += identical("Forgejo line", forge, 1) if forge else []
    out += [f"{rel(p)}: runs gh without the Forgejo line" for p, t in skills.items() if re.search(r"\bgh (?:pr|run|api|label) ", t) and rel(p) not in forge and p.parent.name != "forge"]

    # a reference a skill points at must exist in its own plugin
    for p, t in {**skills, **refs, **agents}.items():
        plugin = root / p.relative_to(root).parts[0]
        out += [f"{rel(p)}: {r} does not exist" for r in sorted(set(REFERENCE.findall(t))) if not (plugin / r.rstrip(".")).exists()]

    if base:
        for p, t in skills.items():
            old = subprocess.run(["git", "-C", str(root), "show", f"{base}:{rel(p)}"], capture_output=True, text=True)
            if old.returncode == 0:
                out += [f"{rel(p)}: trigger phrase dropped: {x}" for x in sorted(triggers(old.stdout) - triggers(t))]
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base")
    problems = check(pathlib.Path(__file__).resolve().parents[2], ap.parse_args().base)
    print("\n".join(problems) or "Invariants hold: agents, frontmatter, shared text, references, triggers")
    sys.exit(bool(problems))
