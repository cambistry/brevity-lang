---
created: 2026-12-22
depends_on: a-bind-is-one-node-its-type-always-set
assigned: Chriss-Mac-mini
---
# The `front` test project

notes/front-end-tests-2026-12-22.md decisions 2–4. The user, 2026-12-22: front-end rules tested
once, where they're decided, ahead of the restructure tickets in Queued.

## Want

- A jest project `front`, its tests in `__tests__/front/`, run once by `npm run test` (not by the
  target projects), and its own `npm run test:front`. memory/testing.md updated for it.
- A helper that compiles a source to the validated tree and stops: no target, no codegen
  (`__tests__/helpers.js`, beside `compileSource`).
- A printer of a node's contract fields (`g Integer = 5`, `b :~Box = Box() declared`), so a test
  reads as the tree it means. Its form for a node of several contract fields is the note's open
  question: propose it, the user decides.
- A first contract: a bind's `ty` and `declared` (settled by `a-bind-is-one-node-its-type-always-set`).
  `__tests__/types/bind_node.test.js` moves into `front`, written with the printer.
- The project's name (`front` or `front_end`) is the note's open question: `front` unless the user
  says otherwise.
