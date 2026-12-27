# Design findings on 14-undo-import

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-27 | DR-1 | "`MutationError` drops Retry only for a 413. This change adds a second permanent refusal, the undo's 409 ("Import N is already undone"), and that still gets a Retry." mutation-error.tsx:16-29 | "In `MutationError`, treat 409 like 413 (no Retry)." | FIXED: undoing an Import > offers no Retry for an undo the backend refuses, since the same undo is refused again — red /home/skrymer/Development/git/njord/.git/skrymer-ai/red/DR-1.log |
| 2026-12-27 | DR-2 | "The model gains a fourth outcome, but the glossary defines only the Refused and Flagged ones." domain/Import.kt:9 and :15 | "Add one sentence to the **Import** entry." | RULED: "Add undone to context" — the Import entry says an undone Import stays in the history, with the counts it had, and can't be undone again (94644d6) |
| 2026-12-27 | DR-3 | "The test of `GET /api/imports`' `undoable` field makes its undone Import with `undo(...)`, which is the MockMvc `POST`." ImportUndoTest.kt:127 | "Arrange it through the port: `imports.storeImport(account, COFFEE).let { imports.undo(it.undone()) }`." | REFACTORED: 8d509fd — check /home/skrymer/Development/git/njord/.git/skrymer-ai/red/DR-3-check.log |
