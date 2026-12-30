# Design findings on 111-upgrade-skrymer-ai-0.11.0

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-30 | DR-1 | The shell's 502 body has a text `detail`. `reasonOf` treats any text `detail` as the backend's reason and prints it. DESIGN.md asks for the second wording. | In `reasonOf`, return undefined when the body's `status` is 502, with a new case in load-error.test.tsx. | FIXED: LoadError > says the backend didn't answer when the desktop shell couldn't reach it, not the network's error — red /home/skrymer/Development/git/njord/.git/skrymer-ai/red/CR-1.log |
