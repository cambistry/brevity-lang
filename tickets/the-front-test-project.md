---
created: 2026-12-22
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-front-test-project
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

## Done

- **The project:** `front` in jest.config.js, its tests `__tests__/front/**/*.test.js`, kept out of
  every target project (with plover's and the board's). `npm run test` runs it in its first jest
  run; `npm run test:front` alone. `--listTests`: `front` lists `__tests__/front/bind.test.js`; js,
  erlang, rust, dom, browser, plover and board list none of `__tests__/front/`. memory/testing.md
  says where a front-end rule's test goes and how it runs.
- **The helper** is `__tests__/front/helpers.js`, not `__tests__/helpers.js`: that one starts a
  target's runner as it's imported, and `front` has no target. `compileTree(source, options)`
  extracts and runs `compileAst` (src/compile_ast.js) with a codegen that returns the tree: the
  lowered tree as every target gets it. Classes aren't flattened (`flatten` is a target's choice).
  `functionIn(tree, name, actor)` finds a function.
- **The printer,** `printContract(node)`: one line per node, its contract fields alone. Proposed
  form, for the user: a bind is `name Type`, the type shown as the language writes it (`show`,
  src/type_enc.js: `Integer`, `(Integer) -> (Integer)`, `Box` for `:~Box`), then ` declared` when
  its type is the declaration its value is checked against. No value: a bind's value is a node of
  its own, printed by its own contract once it has one. A node kind with no contract is refused
  (`no contract for a Reply`). For a node of several fields (a call), the same shape is proposed:
  its name or form, then each contract field in a fixed order, `name value` where it isn't a
  type. The type is read from `typeNameEnc`, the field the bind's type is set in; it becomes `ty`
  with `ty-is-the-one-type-field`.
- **The first contract:** a bind's type and `declared`. `__tests__/types/bind_node.test.js` is
  `__tests__/front/bind.test.js`, written with the printer.
- **Found:** in the lowered tree a held actor's `b = Box()` is not `declared`; the old test said it
  was because it ran `validate` alone, without the instance types `extract` gives the tree and
  `compileAst` keeps (`withInstanceTypes`). With `Box`'s instance type known, the check doesn't
  give the bind its type as written. The test now holds the compile's answer (`b Box`).
  `a-bind-is-one-node-its-type-always-set`'s Done said otherwise of a compile; it held only for
  `validate` alone.
- The project's name is `front`, the ticket's default.

### Probed

No compiler or target source changes (test config, a test and its helper, memory): generated code
is `main`'s on every target.

| What | main | branch |
|---|---|---|
| `jest --listTests --selectProjects front` | no project | `__tests__/front/bind.test.js` |
| the same for js, erlang, rust, dom, browser, plover, board | `bind_node.test.js` on the four targets | none of `__tests__/front/` |
| `npm run test:front` | no script | 3 passed |
| the bind's printed contract, body and file level | (validate alone: `b` declared) | lowered tree: `b Box`, `n Integer declared`, `h Integer declared` |
