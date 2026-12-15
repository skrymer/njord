# Design findings on feat/design-system

The design reviewer’s findings on this branch, logged by core’s sign-off. The retro reads every
branch’s log: a finding that recurs becomes a lint or architecture-test rule.

| date | id | finding | remedy | resolution |
| --- | --- | --- | --- | --- |
| 2026-12-15 | DR-1.a | money-in doubles as success (Imported badge, import-success icon) | add a success role, token and badge variant | REFACTORED: 5a114e7 — check /tmp/claude-1000/-home-skrymer-Development-git-njord/d0d31e62-803b-4966-95ff-dacb62b3443c/scratchpad/dr1-check.log |
| 2026-12-15 | DR-1.b | money-in doubles as success (Imported badge, import-success icon) | use the success role where money-in meant success | REFACTORED: 5a114e7 — check /tmp/claude-1000/-home-skrymer-Development-git-njord/d0d31e62-803b-4966-95ff-dacb62b3443c/scratchpad/dr1-check.log |
| 2026-12-15 | DR-2 | type scale defined twice: shadcn components keep stock text-xs/text-sm | pin --text-xs/--text-sm to type-caption/type-body values | REFACTORED: 5040fe4 — check /tmp/claude-1000/-home-skrymer-Development-git-njord/d0d31e62-803b-4966-95ff-dacb62b3443c/scratchpad/dr2-check.log |
| 2026-12-15 | DR-3.a | App.test builds ThemeProvider inline and skips StrictMode | add a renderWithProviders helper under test/ that wraps StrictMode around ThemeProvider | REFACTORED: 4cfc899 — check /tmp/claude-1000/-home-skrymer-Development-git-njord/d0d31e62-803b-4966-95ff-dacb62b3443c/scratchpad/dr3-check-4cfc899.log |
| 2026-12-15 | DR-3.b | App.test builds ThemeProvider inline and skips StrictMode | render App.test through renderWithProviders | REFACTORED: 4cfc899 — check /tmp/claude-1000/-home-skrymer-Development-git-njord/d0d31e62-803b-4966-95ff-dacb62b3443c/scratchpad/dr3-check-4cfc899.log |
| 2026-12-15 | DR-4 | considered and dropped as a nit: global data-preview hover/focus/active variants | none | No remedy: the reviewer dropped it itself. The variants only let the design page pin a state; outside features/design-system, frontend/src mentions data-preview only in index.css's variant definitions and input-group.tsx's focus selector, which read it; only the design page sets it |
