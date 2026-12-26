# Design findings on 78-parallel-test-forks

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-26 | DR-1 | The change adds the 6th and 7th hand-written copies of "read `app.data-dir`, else `build/test-data/default`" | Extract Function: one top-level test function beside `ForkDataFolder.kt` that returns the run's data folder, used by all seven classes | REFACTORED: be81fd0 — check /home/skrymer/Development/git/njord/.git/skrymer-ai/sign-off/run-78/shipped-1.log |
| 2026-12-26 | DR-2.a | The `test` task puts its clusters in `/dev/shm/njord-test-data-<user>` when at least 4 GB is free there and in RAM, else under `build/test-data`. Neither ADR 0001 nor issue #78 records this exception. The same command uses different storage depending on free RAM that minute, so a flush- or disk-timing failure can show on one run and not the next | Remove `testDataInMemory` and `hasRoomInMemory()`, or record the exception | DECIDED: kept and recorded, since the disk alone saves 51 s, less than the minute the issue asks for, /home/skrymer/Development/git/njord/.git/skrymer-ai/sign-off/run-78/times.txt — D-1 |
| 2026-12-26 | DR-2.b | The comment at `backend/src/main/resources/application.properties:7-8` ("points app.data-dir under build/ for every runner of the tests: Gradle, ...") is now wrong | correct the comment | REFACTORED: be81fd0 — check /home/skrymer/Development/git/njord/.git/skrymer-ai/sign-off/run-78/shipped-1.log |
