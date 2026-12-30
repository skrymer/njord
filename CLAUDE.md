<!-- skrymer-ai:start -->
## Workflow

This project follows the skrymer-ai workflow. Its specifics (stack roots, TDD-gated trees, skill rules) live in `.claude/skrymer-ai.config.mjs`, never in the plugins.

- Install the tools `mise.toml` pins with `mise install`, and run the dev commands in the `justfile` with `just` (`just --list` names them).
- Build test-first, one red-green cycle at a time (`/core:tdd`). The TDD gate judges every write to a gated file.
- A correction you could describe in one sentence (a wrong word, a typo, a broken thing put back to what was meant) needs no plan, even when you are asked for one: go straight to a failing test (`/core:tdd`). Plan it when it adds or changes what a screen, an endpoint, a job or a rule over data does, who may do something, or behaviour an existing test pins, when it touches more than one module, a public API or a migration, or when its cause is unclear. The TDD gate and the sign-off run either way.
- Settle a plan by talking it through (`/core:grill-with-docs`), not with plan mode. Terms go in `CONTEXT.md`, decisions in `docs/adr/`.
- The architecture's C4 diagrams live in `docs/architecture.md`, in Mermaid. Update them in the change that adds or removes a container or an external system, or changes how two of them talk.
- Turn a settled plan into an epic (`/core:to-epic`) and vertical-slice issues (`/core:to-issues`).
- Fix a bug by reproducing it first (`/core:diagnose`), and hand work over with `/core:handoff`.
- Before committing, sign the change off with `/core:feature-sign-off`. Nothing is pushed unsigned.
<!-- skrymer-ai:end -->
