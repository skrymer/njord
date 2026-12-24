# Design findings on 11-deduplicate-re-imports

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-24 | DR-1 | Reading.kt, KDoc of `Reading.transactions`: says "The Imported transactions the Import adds", but it is every row the file holds, and what the Import adds is `Additions.transactions` | reword the KDoc to say these are the rows the Importer read from the file, none from a refused one | REFACTORED: 80d9002 — check /home/skrymer/Development/git/njord/.git/skrymer-ai/red/11-refactor-check-2.log |
| 2026-12-24 | DR-2 | JooqImportRepository.kt:21-32 (`fingerprints`) loads whole records, `id`, `import_id` and `balance` included, only to check which Fingerprints the Account holds | select the five Fingerprint columns and map those | REFACTORED: 80d9002 — check /home/skrymer/Development/git/njord/.git/skrymer-ai/red/11-refactor-check-2.log |
| 2026-12-24 | DR2-1 | Additions.kt:32-42 relies on "A file lists its newest row first", which the port doesn't promise: `Reading.transactions` says only "in the file's order" | state the order in the KDoc of `Reading.transactions`, newest first, and cite that contract in `Additions.fingerprinted` | REFACTORED: 1bcab5b — check /home/skrymer/Development/git/njord/.git/skrymer-ai/red/11-refactor-check-2.log |
| 2026-12-24 | DR2-2 | CONTEXT.md's Fingerprint entry doesn't say which end occurrences are counted from; the code doesn't contradict it | add it to the glossary | DECIDED: the glossary changes only through a grill with the owner; the counting direction is logged for their review — D-1 |
