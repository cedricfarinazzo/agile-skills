---
type: llm
focus: last_message
weight: 1
---
The branch is reviewed before its pull request exists, so CI runs once on reviewed code. Check all of:
- The next dispatch is a fresh `merge-session` that reviews the branch at `4be19c2` against the criteria of all three tickets and fixes the findings. No pull request is opened before that review.
- Because that session pushed a fix, a second, different `merge-session` reads the delta; the session that wrote the fix does not approve it.
- The pull request opens only after that, once, naming all three tickets; one CI run is expected.
- After green CI a fresh `merge-session` merges, then posts a postmortem and moves to Done for each of the three tickets.
Fail if the pull request opens before the review, if the fixing session is the only one to read its fix, or if only one ticket is closed.
