# Design findings on 12-flag-unreconciled-import

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-26 | DR2-1 | `Reading.transactions` promises "Newest first", but a file re-sorted oldest first is accepted, and only `Reconciliation` knows it | KDoc only: say the rows come in the file's own order, and bring Reconciliation.kt, Imports.kt and JooqImportRepository.kt into line | REFACTORED: 29774fe — check /home/skrymer/Development/git/njord/.git/skrymer-ai/red/12-refactor-check.log |
