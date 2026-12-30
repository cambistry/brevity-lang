---
created: 2026-12-29
blocked: design
---
# Fix: a local function's name isn't bound as other names are: a rebind unchecked, one bound after it callable

Found working `rust-a-destructure-rebinding-a-name-is-an-internal-error` (2026-12-29), on `main` too
(fa0ef06b6).

Problem: a bind of a function literal is skipped by the rebind check (`checkRebind`, src/validate.js:
`s.value?.type === 'Function'`), so a local function's name takes no type there.

```brevity
@g = {
  f = (x Integer) -> x
  f = 1                        \ compiles: a rebind of a function's name to an Integer
  return 2
}
@h = {
  f = (x Integer) -> x
  f = (y Integer) -> y + 1     \ "a function value with no row in the arm table (:h:f)", an internal error
  return f(1)
}
```

A param of a function type rebound to a value is refused (`Cannot bind 'f' to a value that is Integer: a
rebind keeps the name's type, (Integer) -> (Integer)`), on `t/every-name-and-call-has-its-type`.

Expect: a local function's name keeps its type as any name does: `f = 1` refused with the rebind's
message; `f = (y Integer) -> y + 1`, a function of the same type, either compiles and replies `2`, or is
refused by a rule (a function's name bound once), not an internal error.

Tests: a `front` test of each; a runtime test of the second on every target if it compiles.

## From `fix-a-local-function-calling-one-bound-after-it-compiles-and-fails-on-every-target` (merged 2026-12-29)

_Fix: a local function calling one bound after it compiles, and fails on every target_

Found reviewing `rust-fails-two-of-the-reply-shape-tests` (2026-12-29). The same on `main`
(ae2b71d6e).

Problem: the front end accepts a local function that calls another bound after it, and every target
then fails: js at run time, erlang and rust at build.

```brevity
@mutual = (n Integer) -> {
  ev = (k Integer) -> {
    if k <= 0 { return (1, 0) }
    a Integer, b Integer = od(k - 1)
    return (b, a)
  }
  od = (k Integer) -> {
    if k <= 0 { return (0, 1) }
    a Integer, b Integer = ev(k - 1)
    return (b, a)
  }
  x, y = ev(n)
  return (x, y)
}
```

| `op: { mutual: 3 }` | js | erlang | rust |
|---|---|---|---|
| | replies `ex: { mutual: 'error' }` | `variable 'Od' is unbound` | ``cannot find value `od` in this scope`` |

Untyped (`a, b = od(k - 1)`), it's refused on every target: "'a' needs a type: nothing gives its
slot one".

Expect: one of these, the user's to decide before code:
- it runs, `re: [1, 0]` (`ev(3)` → `od(2)` → `ev(1)` → `od(0)`), on every target: a body's local functions see each other, as a file's do;
- or the front end refuses it where `od` is met in `ev`, naming `od` as bound after it.

## Merged from

- `fix-a-local-function-calling-one-bound-after-it-compiles-and-fails-on-every-target`

Each holds its own history. Title before the merge: _Fix: a local function's name rebound is unchecked, or an internal error_.

## Blocked

**The rebind (`@g`, `@h`): done on `main`** (45ea535e2). Both are refused by a rule, "'f' is bound to a
function, which is never bound again (line 3): bind a new name", which the Expect allows. Held by
`__tests__/front/operators/rebind_kinds.front.test.js` ("a name bound to a function or a constructor,
bound again"). Nothing left to build there.

**Question (the namespace, yours), from the merged ticket:** a body's local function calling one bound
after it (`@mutual`'s `ev` calling `od`). Which is it?

- **A.** A body's local functions see each other, as a file's do: `mutual(3)` replies `re: [1, 0]` on
  every target.
- **B.** The front end refuses it where `od` is met in `ev`, naming `od` as bound after it.

Today, on `t/a-function-value-reaches-the-function-it-names` (on `main` 45ea535e2): it compiles to an
internal error on js, "untagged values", typed (`a Integer, b Integer = od(k - 1)`).

Leaning B: a body's names are bound in order elsewhere (a value read before its bind is refused), and A
needs every target to hoist a body's functions. Nothing is built. It would be the parent's next child.
