<!-- skrymer-ai:start -->
## Workflow

This project follows the skrymer-ai workflow. Its specifics (stack roots, TDD-gated trees, skill rules) live in `.claude/skrymer-ai.config.mjs`, never in the plugins.

- Install the tools `mise.toml` pins with `mise install`, and run the dev commands in the `justfile` with `just` (`just --list` names them).
- Build test-first, one red-green cycle at a time (`/core:tdd`). The TDD gate judges every write to a gated file.
- Settle a plan by talking it through (`/core:grill-with-docs`), not with plan mode. Terms go in `CONTEXT.md`, decisions in `docs/adr/`.
- The architecture's C4 diagrams live in `docs/architecture.md`, in Mermaid. Update them in the change that adds or removes a container or an external system, or changes how two of them talk.
- Turn a settled plan into an epic (`/core:to-epic`) and vertical-slice issues (`/core:to-issues`).
- Fix a bug by reproducing it first (`/core:diagnose`), and hand work over with `/core:handoff`.
- Before committing, sign the change off with `/core:feature-sign-off`. Nothing is pushed unsigned.
<!-- skrymer-ai:end -->
