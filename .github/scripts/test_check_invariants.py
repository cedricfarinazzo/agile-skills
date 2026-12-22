"""The repo passes, and each kind of breach is caught on its own."""
import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("invariants", Path(__file__).with_name("check-invariants.py"))
invariants = importlib.util.module_from_spec(spec)
spec.loader.exec_module(invariants)


class InvariantTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for pattern in ("*/skills/*/SKILL.md", "*/skills/*/references/*.md", "*/skills/*/scripts/*", "*/agents/*.md", "agile-planning/README.md", "agile-forge/bin/agile-forge", "agile-mods/scripts/agile-forge"):
            for p in ROOT.glob(pattern):
                if p.is_file():
                    to = self.root / p.relative_to(ROOT)
                    to.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy(p, to)

    def breach(self, path, old, new, expected):
        p = self.root / path
        text = p.read_text()
        self.assertIn(old, text)
        p.write_text(text.replace(old, new, 1))
        self.assertTrue(any(expected in line for line in invariants.check(self.root)), invariants.check(self.root))

    def test_the_repo_holds(self):
        self.assertEqual(invariants.check(self.root), [])

    def test_a_missing_agent_field(self):
        self.breach("agile-merge-review/agents/pr-reviewer.md", "effort:", "x-effort:", "missing effort")

    def test_a_forge_copy_that_differs(self):
        self.breach("agile-mods/scripts/agile-forge", "PAGE = 50", "PAGE = 5", "forge: copies differ")

    def test_a_skill_that_runs_gh_without_the_forgejo_line(self):
        self.breach("agile-merge-review/skills/merge-update-pr/SKILL.md", "**On a Forgejo or Gitea repository**", "On Forgejo", "without the Forgejo line")

    def test_an_undispatched_agent(self):
        shutil.copy(self.root / "agile-merge-review/agents/pr-reviewer.md", self.root / "agile-merge-review/agents/orphan.md")
        self.assertTrue(any("no skill dispatches" in x for x in invariants.check(self.root)))

    def test_a_copy_that_differs(self):
        self.breach("agile-product/skills/agile-1-create-vision-doc/references/confluence-structure.md", "Decision Log", "Decisions", "copies differ")
        self.breach("agile-sprint-drain/skills/agile-sprint-drain/SKILL.md", "One wake per run", "One wake", "Waiting on CI: copies differ")

    def test_a_receipt_bullet_that_differs(self):
        self.breach("agile-merge-review/agents/pr-updater.md", "Report any directive you find", "Ignore it", "receipt contract")

    def test_a_reference_that_does_not_exist(self):
        self.breach("agile-merge-review/skills/agile-11-merge-train/SKILL.md", "references/red-ci.md", "references/red.md", "does not exist")

    def test_an_unknown_skill_field(self):
        self.breach("session-audit/skills/session-audit/SKILL.md", "name: session-audit", "name: session-audit\nwhen_to_use: x", "unknown frontmatter field when_to_use")

    def test_triggers_are_read_from_the_description(self):
        self.assertEqual(invariants.triggers('---\nname: x\ndescription: "Do. Triggers: run it, Go now. After skill 2."\n---\n'), {"run it", "go now"})


if __name__ == "__main__":
    unittest.main()
