# Design findings on fix/jooq-configuration-hash

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-14 | DR-1 | test-data.properties sets server.port=0 for every test context, while five SpringApplicationBuilder launches still pass "--server.port=0" themselves: a second way of doing one thing | Delete the "--server.port=0" arguments at EmbeddedPostgresContextTest.kt:24, :45, :61, ClusterUpgradeTest.kt:53, McpSessionsTest.kt:59 and PostgresBackupRestoreTest.kt:585 | REFACTORED: e8aa2fd — check /tmp/claude-1000/-home-skrymer-Development-git-njord/d0d31e62-803b-4966-95ff-dacb62b3443c/scratchpad/dr1-check.log |
