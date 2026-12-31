# Design findings on 112-splash-image

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-31 | DR2-1 | the Settings ▸ Design page test sits in app.spec.ts, which the README keeps for what every app has | move it to a spec file of its own | DONE: edf9c6d — a move alone: the 156 assertion lines of the two files are the same before and after, /tmp/claude-1000/s/651045595919/scratchpad/so112/moved.txt; passed in /tmp/claude-1000/s/651045595919/scratchpad/so112/check-e21d4a7.log and /tmp/claude-1000/s/651045595919/scratchpad/so112/smoke2.log. The lint's REFACTORED form refuses it by mistake: an unpaired quote in a regex of another test runs its reading on over the moved one, https://github.com/skrymer/skrymer-ai/issues/661 |
| 2026-12-31 | DR2-2 | the PostgreSQL upgrade test asserts the splash image's own pixel size, which no user sees | drop the image line from that toMatchObject | FIXED: an update that brings a new major version of PostgreSQL upgrades the data behind the splash, keeping it all, and the old data goes on the start after — red /home/skrymer/Development/git/njord/.git/skrymer-ai/red/DR2-2.log |
