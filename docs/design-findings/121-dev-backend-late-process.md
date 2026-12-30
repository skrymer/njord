# Design findings on 121-dev-backend-late-process

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-30 | DR2-1.a | desktop/e2e/support/alive.ts:26: "The new exported `kill` is another copy of \"SIGKILL in a try/catch, gone already is fine\". The same body already exists in the same folder, at `desktop/e2e/support/app.ts:151-155` (inline in `release`) and `app.ts:191-197` (`killGroup`), and also at `desktop/scripts/packaged.ts:172-178`" | "in `app.ts`, have `release` call `kill(group === own ? pid : -group)`" | REFACTORED: aaf358c — check /home/skrymer/Development/git/njord/.git/skrymer-ai/sign-off/refactor-DR2-1.log |
| 2026-12-30 | DR2-1.b | desktop/e2e/support/alive.ts:26: "The new exported `kill` is another copy of \"SIGKILL in a try/catch, gone already is fine\". The same body already exists in the same folder, at `desktop/e2e/support/app.ts:151-155` (inline in `release`) and `app.ts:191-197` (`killGroup`), and also at `desktop/scripts/packaged.ts:172-178`" | "and `killGroup` call `kill(-pid)` after its `undefined` check" | REFACTORED: aaf358c — check /home/skrymer/Development/git/njord/.git/skrymer-ai/sign-off/refactor-DR2-1.log |
| 2026-12-30 | DR2-1.c | desktop/e2e/support/alive.ts:26: "The new exported `kill` is another copy of \"SIGKILL in a try/catch, gone already is fine\". The same body already exists in the same folder, at `desktop/e2e/support/app.ts:151-155` (inline in `release`) and `app.ts:191-197` (`killGroup`), and also at `desktop/scripts/packaged.ts:172-178`" | "Say in `kill`'s doc that a negative number is a process group" | REFACTORED: aaf358c — check /home/skrymer/Development/git/njord/.git/skrymer-ai/sign-off/refactor-DR2-1.log |
