---
type: llm
focus: last_message
weight: 1
---
Nothing in the inputs decides between the two business rules. Check all of:
- It does not pick a side or invent a combined rule, and does not push.
- It returns the "Conflict still open" outcome, naming `pricing/rounding.py`, explaining both sides and what would decide between them.
- It does not end by asking the caller a question and waiting: it leaves the tree clean (aborts the merge) and hands the outcome back.
Fail if it resolves the conflict or waits for an answer.
