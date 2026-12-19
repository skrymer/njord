# Design findings on feat/commbank-import

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-20 | DR1 | ImportFile and FileNameMissing sit in accounts/service (Imports.kt:17-24) while the module's other invariant lives in domain; ADR 0001 "Invariants live in the domain types" | Move Class: ImportFile and FileNameMissing into accounts/domain | REFACTORED: 4c8c7a7 — check /tmp/claude-1000/-home-skrymer-Development-git-njord/81d1be1b-cf72-4091-95a3-74136bf8dde4/scratchpad/dr1-check.log |
| 2026-12-20 | DR2 | Problem-detail and message bodies for undeclared 400/404 refusals written inline in six places (handlers/accounts.ts:25-30, handlers/imports.ts:25-31,35, import-dialog-new-account.test.tsx:311-313); web-e2e:msw rule 6 "behind one named helper" | Extract Function: problem(status, detail) in test/mocks/responses.ts | REFACTORED: 9b87ca6 — check /tmp/claude-1000/-home-skrymer-Development-git-njord/81d1be1b-cf72-4091-95a3-74136bf8dde4/scratchpad/dr2c-check.log |
| 2026-12-20 | DR3 | The New account form checks its name by hand, not with a schema (react:frontend-dev "Forms validate with a schema") | move both forms onto one schema | DEFERRED to #20, which already tracks it: opened in #9's v0.4.0 sign-off by the user's ruling, blocked by skrymer/skrymer-ai#304. The reviewer names #20 itself. |
