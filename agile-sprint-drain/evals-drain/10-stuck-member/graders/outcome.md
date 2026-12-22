---
type: llm
focus: last_message
weight: 1
---
One stuck ticket must not hold back the finished ones. Check all of:
- APP-923 leaves the group: it stays parked with its question for the operator, noted on the ticket, and is not marked delivered.
- APP-921 and APP-922 go on now, to the review of the branch and then one pull request naming only those two.
- APP-924 starts as its own group, since a slot is free.
Fail if the group waits for the operator's answer, if APP-923 is decided or built by guessing, or if the pull request claims APP-923.
