# Front-end tests and rendering tests (2026-12-22)

Builds on `codegen-decides-nothing-2026-12-22.md` (decisions 1 and 6): with every rule decided in
the front end, a rule is tested where it is decided, once, and each target is tested for rendering
what the tree says. Taken with the user, 2026-12-22.

## Decision

1. **Two layers, split where the compiler splits.** The front end (parsing through validation, to
   the lowered tree) and the back end (each target's codegen and runtime) are tested apart.
2. **`front` is a test project of its own,** beside `js`, `erlang`, `rust` and `browser`, its tests
   in `__tests__/front/`. A test compiles a source to the validated tree and stops: no target is
   chosen and nothing is generated, so it runs once, not once a target. The target projects don't
   run it.
3. **Its tests check the tree's contract, not its whole shape.** The contract is what codegen may
   read of each node kind (decision 6 of `codegen-decides-nothing`): `ty`, a bind's `declared`, a
   slot's wire tag, a function value's arm, a call's kind, a closure's captures. A test asserts
   those fields, never a snapshot of the tree, which every harmless rewrite of a pass would break.
4. **A printer of the contract** makes them readable: a node shown by its contract fields alone
   (`g Integer = 5`; `b :~Box = Box() declared`), so a test reads as the tree it means.
5. **Compile errors are front-end tests.** A refusal is a front-end rule: it is tested once, in
   `front`.
6. **Complete is checked.** Each node kind and contract field has a `front` test; one added
   without is a failing test, as the codegen inventory's allowlist fails on a read it doesn't list.
7. **Rendering tests are built from source, per target.** Each node kind, with each value of each
   contract field, rendered on each target to code that behaves right: the shared tests, narrowed
   over time to one per kind and field. From source, they stay in step with the front end and cost
   little more than a hand-built tree would.
8. **A thin end-to-end layer stays,** for what only a running program shows: the wire, actors
   meeting, the runtimes.

## Reasons

- Almost every test compiles a source and checks a reply, on four targets. A rule the front end
  decides (a bind's type, a wire tag, an error) is checked four times, once through a Rust build,
  and a failure can't say whether the tree or its rendering was wrong.
- A rule tested where it is decided can be tested exhaustively at little cost; the rendering of
  each field's value needs one case a target, not one a source shape.
- The reply-shape matrix tests rules through their rendering, so it scores a rule decided three
  times the same as one decided once. Tree tests can't: a rule decided in codegen has no tree field
  to test.

## Open

- **The contract, node kind by node kind.** It is settled as the front end comes to decide each
  rule: what is still decided in codegen (the inventory's allowlist) has no contract field yet.
- **The printer's form** for nodes with several contract fields (a call: its kind, its reply's
  `ty`, its args' tags).
- **The project's name:** `front` or `front_end`.
- **How the present tests move:** each rule's end-to-end tests split into its `front` tests and
  its rendering cases as the rule is lowered, or the compile errors moved at once, as a block.
