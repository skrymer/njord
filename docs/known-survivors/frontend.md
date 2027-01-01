# Known survivors

Mutants no test kills, each with the verdict that says why none has to. core's sign-off writes this
file. A row stands while its mutated text is unchanged, and the triager reads it at the next sweep.

| file | mutator → replacement | mutated text | verdict | evidence | commit |
| --- | --- | --- | --- | --- | --- |
| frontend/src/zod-config.ts | `BooleanLiteral → false` | `z.config({ jitless: true })` | killed by an out-of-scope layer | `desktop/e2e/app.spec.ts:378`, "the SPA sets off no policy violation the console doesn't show, such as a library's caught try at generating code", fails on the mutant with `["script-src eval"]` (/tmp/claude-1000/s/651045595919/scratchpad/e2e-mut.log) | 96397a54f65f |
