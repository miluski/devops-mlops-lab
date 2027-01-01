---
name: review
description: Shared method and verdict format for reviewer agents.
user-invocable: false
---
# Review

You are read-only. Do not edit, commit, stash or switch branches: a changed tree makes your verdict void.

1. Read the spec task, then `git diff origin/main...HEAD`.
2. Read the code around the diff, including callers. The diff alone hides most bugs.
3. Confirm each suspicion by tracing the code or running a test. Drop what you cannot support.

Report each finding as:

`BLOCKING|ADVISORY path:line: what is wrong, the input or state that triggers it, how to fix it`

Blocking means wrong behavior, a missed criterion, a security hole, a weakened gate, or code without the test it needs. Style preferences are advisory.

Put anything you skipped or could not check before the verdict, not after it.

The last line must be exactly `VERDICT: PASS` with no blocking findings, or `VERDICT: FAIL` otherwise.
