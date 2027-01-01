# Design findings on 20-import-dialog-form-schema

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2027-01-01 | DR-1 | the change adds a second kind of module to `lib/`, the app's own configured Zod, which the ADR's layout doesn't allow for | amend the ADR's `lib/` line to also name Zod | FIXED: desktop-e2e: the SPA sets off no policy violation the console doesn't show, such as a library's caught try at generating code — red /home/skrymer/Development/git/njord/.git/skrymer-ai/red/ADR-1.log — D-1 |
| 2027-01-01 | DR-2 | The render still looks `choice` up again and passes `account?.id` to the schema, so the same question, "is this an Account?", is answered in three places | delete the `account` lookup and parse `accountId: choice` | REFACTORED: 40ec27e — check /tmp/claude-1000/s/651045595919/scratchpad/so20/refactor2-check.txt |
