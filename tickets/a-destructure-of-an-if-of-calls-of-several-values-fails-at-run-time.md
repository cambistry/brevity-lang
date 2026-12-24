---
created: 2026-12-24
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-destructure-of-an-if-of-calls-of-several-values-fails-at-run-time
---
# A destructure of an `if` of calls of several values fails at run time

From `one-answer-to-what-a-call-replies`' review (2026-12-24); on `main` too.

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
@nested = (m Integer) -> {
  x, y = if (m == 0) pair() else other()
  return x + y
}
```

`{ nested: 1 }`: js `ex: "'_': the destructure got 2 values for 1"`, erlang `ex: error`, rust
`re: 7` (right). It compiles on every target.

That ticket made the typer the one answer to what a call replies, refused a bind of one value
to such an `if` (`v Integer = if (…) pair() else other()`), and lowered a returned one
(`lowerReturnedIfs`). A destructure of one, each branch replying the destructure's slots, is
neither: each branch's reply should be destructured as a call's is.

## Want

- `x, y = if (c) pair() else other()` replies `7` on every target; typed slots too.
- A branch replying another count than the destructure's slots is refused at compile, as a
  destructure of a call is.
- A `front` test of the `if`'s type and its refusals; one runtime test per target.

## Done

No lowering: the `if` stays in its function, its branches as written.

- **Type** (src/typing.js, already on `main`): `ifValue` joins branches of whole replies, so
  `if (c) pair() else other()` is `(Integer, Integer)`, and branches of different shapes a union
  of them. New: a destructure of a union of shapes (`destructure`, `slotsOf`) types each name by
  its slot in each shape, joined; a name some shape lacks has none. That also types `:a, :b = f()`
  of a function whose returns differ in shape (`(a, b)` and `(a, b, c)`), `'a' needs a type` on
  `main`.
- **Checks** (src/validate.js `checkTypedValues`, `ifSlots`): the destructure's count and names
  against each branch's reply, as `checkPositionalCount` and `checkNamedReturns` check a call's
  paths, and for a file's or a class's destructure through the cell holding the `if`
  (src/parser.js lowerBodyDestructures). `Arity mismatch: a branch of the if gives 2 positional
  values, and this destructure takes 3`; `Cannot destructure 'q' from the if: a branch gives no
  named 'q'`. A branch that returns and a writing branch keep `main`'s refusals.
- **Tree** (src/call_types.js `markTupleIfs`, src/tree_contract.js `IfExpr.tuple`): an `if` held
  or taken apart (a destructure's source, a bind's or a cell's value) whose type is a shape of
  several or named values, or a union with one, is marked `tuple`, its nested `if`s too. Printed
  by `printContract` (`if (Integer, Integer) tuple`).
- **Codegen reads `tuple`** and decides nothing: js `genIfChain`/`genIfBlockStatements` emit a
  branch's value whole (`genWholeValue`), and a destructure makes the `if` once
  (`destructureSource`); erlang `genIfExpr`/`genIfBranch`/`genIfBlockBody` leave off
  `bv_object_one`; rust takes an enclosing actor's call (`wholeReply`, in the existing
  `outerFnCall` arm) and an instance's reply (`rustBranchValue`) whole, and holds the `if` once
  (`genRustDestructureAssignBody`).
- **The hold** (`a-hold-of-an-if-of-calls-of-several-values-fails-at-run-time`, `...t = if …`):
  covered. The bind's value is marked as a destructure's source is; `@held` in the runtime test
  replies on every target. It closes with this one. Its second case, a lambda's returned `if` of
  tuples read by an accessor (`t.k`), is no form: a tuple has no accessors
  (notes/a-tuple-is-destructured-only-2026-12-24.md).
- Tests: `__tests__/destructure/if_sources.test.js` (every target: handler, typed, braced and
  else-if branches, named, the hold, an instance's call, a rest over different counts, names over
  different shapes, a call's too, file and class bodies, writing branches in a writer, a lambda,
  a file and a class); `__tests__/front/destructure/if_sources.test.js` (the `if`'s type and
  mark, slots across shapes, each refusal); `__tests__/front/contract.test.js` (`IfExpr.tuple`).

### Probed

Each shape as `@go`'s reply; `main` from a scratch worktree of e747bed7f. ✓ right reply, ✕ wrong
reply or `ex`.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| handler `x, y = if … pair() else other()` | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| file body, typed names | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| class's function | ✕ | ✕ | ✕ | ✓ | ✓ | ✓ |
| class body | ✕ | ✕ | ✕ | ✓ | ✓ | ✓ |
| lambda | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| guard (`if m > 0 { x, y = if … ; return … }`) | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| branches with args (`twice(m)`) | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| an instance's call, else branch (`b.two()`) | ✕ | ✕ | ✕ | ✓ | ✓ | ✓ |
| an instance's call, then branch | not run | not run | not run | ✓ | ✓ | ✓ |
| named (`:a, :b`), untyped and typed | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| file body, named | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| else-if, typed | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| a branch that's a tuple (`(5, 6)`) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| the hold (`...t = if …; x, y = t`) | ✕ | ✕ | ✓ | ✓ | ✓ | ✓ |
| rest over 2 and 3 values (`x, ... = if …`) | not run | not run | not run | ✓ | ✓ | ✓ |
| names over `(a, b)` and `(a, b, c)` | compile error | compile error | compile error | ✓ | ✓ | ✓ |
| a call whose returns differ so | compile error | compile error | compile error | ✓ | ✓ | ✓ |
| writing branches (writer, cell set, lambda, file, class) | runtime test | | | ✓ | ✓ | ✓ |
| `f = () -> (5, 6); x, y = f()` (no `if`) | ✕ | ✓ | ✕ | ✕ | ✓ | ✕ |

The last is `a-lambda-whose-value-is-a-tuple-replies-one-value` (To Do), the same on both. Each
refusal (more names, fewer, a branch of one value, no `else`, a name a branch lacks, a branch that
returns, a writing branch in a non-writer) compiled on the branch: refused, as the front test
holds. Not probed: the deferred path (a branch calling a service): no destructure of a service's
reply in an `if` exists on `main` to compare; an `if` as a function's whole value
(`a-function-returning-an-if-of-differing-counts-is-said-to-return-one-value`, To Do).

## Sent back from review (2026-12-24, second)

Withdrawn from the first send-back: "lower without a function, `if (c) { x, y = pair() } else
{ x, y = other() }`". A branch's binds don't outlive it: that form is `'x' is not defined` on every
target. The rework (9dd5ca1e5: the minted function given its handler's writer mark, `ifOf` in
src/effects.js) answers the first send-back's symptoms on the lowered path; the path itself goes.

**No lowering is needed.** An `if`'s value is its branch's value, and a call's value is its whole
tuple (notes/every-name-is-typed-2026-12-08.md: a call passes its tuple on wherever it stands). So
`if (c) pair() else other()` is a tuple of two, and its destructure is a destructure of a tuple:

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
@nested = (m Integer) -> {
  x, y = if (m == 0) pair() else other()
  return x + y
}
```

rust takes it apart so on `main` (`re: 7`); js and erlang emit a branch's call as one value and
drop the second.

Before readying again, from `main`:
1. The typer types the `if`'s value by its branches' reply shapes; the destructure's count and
   names are checked against them there, as for a call.
2. The lowered tree marks the `if` as holding a tuple; each codegen emits a branch's call as its
   whole reply where the tree says so (notes/codegen-decides-nothing-2026-12-22.md). No codegen
   decides it.
3. No minted function: `lowerDestructuredIfs`, the `__ifof`/`ifOf` handling (src/validate.js,
   src/effects.js) and the `the 'if'` labels go. The branches stay in their function, so a
   writing branch and a `return` in a branch keep `main`'s rules unchanged.
4. Check `a-hold-of-an-if-of-calls-of-several-values-fails-at-run-time` (`...t = if …`) against
   the same rule; if it's covered, say so and close it with this one.
5. The tests stay as the ticket's: the `front` test now of the `if`'s type and its refusals, the
   runtime steps (writing branches included) on every target.

## Review (2026-12-24)

Accepted with follow-up: `a-destructure-of-an-if-checks-its-typed-slots-and-takes-apart-a-branch-of-one-value` (To Do), a rest over a branch of one value (`else one()` on
rust, `else 5` everywhere) and a typed slot no branch holds, both on `main` too.
