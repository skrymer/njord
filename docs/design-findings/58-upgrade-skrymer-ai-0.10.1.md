# Design findings on 58-upgrade-skrymer-ai-0.10.1

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-24 | DR-1 | "There are two mechanisms for one isolation problem." | Delete `SMOKE_RUN` and its comment, and key both specs by `${testInfo.testId}-${testInfo.retry}` | Dismissed: the issue asks for it: "The two smoke tests key their rows by a run id from `process.env.SMOKE_RUN`, set in `playwright.smoke.config.ts`, with `testInfo.testId` and `testInfo.retry`, not by `Date.now()`." Only the user's words change a criterion. |
| 2026-12-24 | DR2-1 | "The script's stop wait is now up to 35 one-second rounds (30 before SIGKILL). It has to finish inside Playwright's `gracefulShutdown` timeout of 40_000 ms. Neither file says so." | at `gracefulShutdown`, say that the timeout must outlast `stop`'s wait in dev-backend.sh | REFACTORED: 6a9b14e — check /tmp/claude-1000/s/042882989948/scratchpad/signoff-check5.log |
| 2026-12-24 | DR2-2 | "`running(pid)` is the third copy of the same `process.kill(pid, 0)` in a try/catch." | one exported `alive(pid)` in desktop's test support, used by all three | REFACTORED: 6a9b14e — check /tmp/claude-1000/s/042882989948/scratchpad/signoff-check5.log |
| 2026-12-24 | DR2-3 | "The fake `curl` succeeds once a file named `answers` exists, and the doc comment describes that state. No test creates the file, so the stand-in backend never answers." | make the fake `curl` `exit 1`, and have the comment say the backend never answers | REFACTORED: 6a9b14e — check /tmp/claude-1000/s/042882989948/scratchpad/signoff-check5.log |
