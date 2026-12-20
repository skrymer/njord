# Design findings on 10-refuse-unreadable-file

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-20 | DR-1.a | domain/Import.kt:12-19 lets status and reason disagree (REFUSED with no reason, IMPORTED with one); the dialog decides refused by status, the screen by reason | add an init check on Import that a reason is present exactly when the status is REFUSED | FIXED: io.github.skrymer.njord.accounts.domain.ImportTest.a Refused import without a reason can't be made — red /home/skrymer/Development/git/njord/.git/skrymer-ai/red/DR-1.a.log |
| 2026-12-20 | DR-1.b | domain/Import.kt:12-19 lets status and reason disagree (REFUSED with no reason, IMPORTED with one); the dialog decides refused by status, the screen by reason | add an init check on Import that a reason is present exactly when the status is REFUSED | FIXED: io.github.skrymer.njord.accounts.domain.ImportTest.an imported Import with a reason can't be made — red /home/skrymer/Development/git/njord/.git/skrymer-ai/red/DR-1.b.log |
| 2026-12-20 | DR-2 | CommBankImporter.kt:41,47,95-97 splits records itself instead of letting CSVParser do it, breaking quoted line breaks | parse the decoded text once with CSVFormat.RFC4180 | FIXED: io.github.skrymer.njord.accounts.persistence.CommBankImporterTest.a row after a quoted line break is named by the line it starts on — red /home/skrymer/Development/git/njord/.git/skrymer-ai/red/DR-2.log |
