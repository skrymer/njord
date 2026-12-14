# Design findings on docs/architecture-choice

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-14 | DR-1.a | moomoo token handoff shell→backend undrawn | name the handoff in the Rel and the Security line | User ruling "Shell holds, lends 2h token". AMENDED: 91fe43e Rel and Security line; render /tmp/claude-1000/-home-skrymer-Development-git-njord/d0d31e62-803b-4966-95ff-dacb62b3443c/scratchpad/render-2.log |
| 2026-12-14 | DR-1.b | moomoo token handoff shell→backend undrawn | move the keyring relationship to the backend | Not done: the user ruled the shell holds the token ("Shell holds, lends 2h token") |
| 2026-12-14 | DR-2 | contexts and terms only in ADR prose; glossary empty | add contexts and terms to CONTEXT.md | Same as CR-10. AMENDED: 91fe43e CONTEXT.md |
