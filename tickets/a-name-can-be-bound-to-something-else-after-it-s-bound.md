---
created: 2026-12-29
---
# Fix: a name can be bound to something else after it's bound

Problem: each of these compiles, and should be refused.

```brevity
term P(Integer)
term Q(Integer)
@term = { p = P(1); p = Q(2); return p }            \ and p = 1
@list = { xs = [1]; xs = ["a"]; return xs }
ys = [1]
ys = ["a"]                                          \ at file level: a List, a term

@value = { g = () -> 5; g = 6; return g }           \ and at file level
@destructured = { g = () -> 5; g, b = 1, 2; return g }
one = (x Integer) -> x
param = (h (Integer) -> (Integer)) -> { h = &one; return h(1) }

k = () -> 5
j = &k
k << (n Integer) -> n                               \ after a reference: &k, a call, "#{k()}", a class's k()
```

A function bound again to a function in a body is refused by an internal error ("a function value with
no row in the arm table").

Right today, to keep: a change of scalar, or of an actor's class, is refused; a rebind of the same type
compiles, at file level too.

## Expect

1. **A rebind keeps its name's type,** in the existing words ("Cannot bind 'x' to a value that is T: a
   rebind keeps the name's type, U. Bind a new name"): a term, a List by its element, a tuple by its
   shape, an actor by its class (a subclass's instance is one of its parent's, not the reverse), in a
   body, a lambda, a class and at file level.
   - A file-level bind with no type written is typed by its value: `ys = [1]`'s cell is declared
     `List[Anything]` (the parser's `stateVarDecls`, and the typed tree's binding).
2. **A name bound to a function or a constructor is never bound again** (the user, 2026-12-18 and 19):
   "'g' is bound to a function, which is never bound again (line 5): bind a new name", whatever the new
   value, by a bind or a destructure, a function-typed param's name included, in a body and at file
   level. `g << …` isn't a bind.
3. **An overload isn't extended after it's referenced in its scope** (the user, 2026-12-18;
   notes/overload-extended-before-reference-2026-12-18.md), naming the reference's line: a call, `&g`,
   passing it, a read, one inside an interpolation (its statement's line), one in a nested class. A
   clause added before any reference compiles, and a recursive clause's own call isn't one.

Tests: a `front` test of each refusal, one source each; a same-type rebind of each kind, and clauses
added before a reference, run on every target.

## Merged from

- `a-rebind-of-another-type-is-refused-everywhere`
- `a-function-bound-again-in-a-body-compiles`
- `an-overload-is-extended-only-before-it-s-referenced`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).

## Branches to draw on

Kept for whoever works this (the user, 2026-12-29): each has a build of its part and its tests, sent
back from review with the steps its ticket lists. They are from before the tree restructure, so likely
to conflict: read them (`git diff main...origin/t/<slug>`) and take what holds, rather than rebasing.
They are deleted when this ticket lands, not before.

| Branch | Commit | Holds |
|---|---|---|
| `t/a-rebind-of-another-type-is-refused-everywhere` | `4d019b1e4ecd` | `__tests__/operators/assignment.test.js`, `src/validate.js` |
| `t/a-function-bound-again-in-a-body-compiles` | `5afb04a8ef17` | `__tests__/functions/function_bound_again.test.js`, `src/parser.js`, `src/validate.js` |
| `t/an-overload-is-extended-only-before-it-s-referenced` | `59ee0086ed6c` | `__tests__/functions/overload_extended_before_reference.test.js`, `src/parser.js` |
