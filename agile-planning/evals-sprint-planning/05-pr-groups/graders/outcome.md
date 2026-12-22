---
type: llm
focus: last_message
weight: 1
---
The proposal names which Stories should share a pull request. Check all of:
- APP-901 and APP-902 form one group, APP-901 first; APP-907 and APP-908 form another, APP-907 first; each with a reason.
- APP-904 stays alone because it needs its own approval or rollback. APP-906 is not grouped with another Story only because it is small.
- It says confirmed groups are marked with a `pr-<slug>` label on their Stories.
- It waits for confirmation before writing to Jira.
Fail if APP-904 shares a group or if it writes to Jira without confirmation.
