# Design findings on 13-money-in-out

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-23 | DR-1.a | import-dialog.tsx:53-63, 286-289: the Import dialog keeps a hand-made list of another feature's query ids (`CHANGED_BY_IMPORT`) matched on the generated key's `_id` through a cast | Invalidate every query after an Import (the user's ruling, https://github.com/skrymer/njord/issues/13#issuecomment-7894444456: "agree, we should refresh") | FIXED: the import dialog > reads everything again once a file is imported, the Accounts included — red .git/skrymer-ai/red/13-DR-1.log |
| 2026-12-23 | DR-1.b | import-dialog.tsx:53-63, 286-289: the Import dialog keeps a hand-made list of another feature's query ids (`CHANGED_BY_IMPORT`) matched on the generated key's `_id` through a cast | Drop the hand-made list of query ids (the user's ruling, https://github.com/skrymer/njord/issues/13#issuecomment-7894444456: "agree, we should refresh") | FIXED: the import dialog > reads everything again once a file is imported, the Accounts included — red .git/skrymer-ai/red/13-DR-1.log |
| 2026-12-23 | DR-2 | MoneyInOut.kt:7-10: `MonthInOut`'s sign invariant (Money in >= 0, Money out <= 0) lives only in its KDoc | Enforce it in an `init` block, red-first | FIXED: MoneyInOutTest > a month's Money in is never below zero — red .git/skrymer-ai/red/13-DR-2.a.log; MoneyInOutTest > a month's Money out is never above zero — red .git/skrymer-ai/red/13-DR-2.b.log |
