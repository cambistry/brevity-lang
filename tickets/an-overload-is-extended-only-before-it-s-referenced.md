---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-overload-is-extended-only-before-it-s-referenced
---
# Fix: an overload can be extended after it's referenced

From `a-function-passed-to-another-file-actor-is-refused-unhandled`: a function value passed out is
the function as it stood where it was passed; a clause added after would change it under the
receiver.

Problem: on `main` (2bfac507), this compiles on js, erlang and rust:

```brevity
g = () -> 5
h = &g
g << (n Integer) -> n
@go = () -> h()
```

## Expect

Decided (the user, 2026-12-18; notes/overload-extended-before-reference-2026-12-18.md): adding a
clause to an overload changes what the composite function does, so an overload may not be
extended after it's referenced in a scope. Compile error.

- A clause added (`g << …`) after any reference to `g` in the scope (a call, `&g`, passing it,
  a read of it) is a compile error naming the reference's line; at file level and in a body.
- Clauses added before any reference compile as they do.
- Compile-error tests for each kind of reference, and one that a later clause before any
  reference still works.

## Done

- **In a body:** where the parser lifts a body's own overload (`settleList` in
  `settleClauseCalls`, src/parser.js), its binds are known by position; a reference to `g`
  (`referenceTo`: a call, `&g`, a read, a sigil; not inside a function whose param is `g`) in a
  statement between its first bind and a later `g << …` is refused: "A clause is added to 'g'
  after it's referenced (line 4): add an overload's clauses before any reference to it".
- **At file level, and in a class:** a clause added (`overloadMode: 'append'` among the actor's
  functions) is refused when a reference to its name in the actor has an earlier line,
  references inside the overload's own clauses aside (a recursive clause calls the whole
  overload when it runs). For the line, `functionDecl` is `located` (src/parser.js); a
  function's line is its last.

Tests: `__tests__/functions/overload_extended_before_reference.test.js`: clauses added before any
reference, then called and passed, at file level and in a body (a runtime test, every target);
compile errors at file level after `&g` and after a call in a handler, in a body after `&g`,
after a call, after passing it.

Filed: `a-recursive-function-with-a-clause-added-overflows-the-compiler` (Exterminate), so the
recursive-clause case can't be tested yet.

### Probed

js compile, `main` (a87d98fb) beside the branch; validation in the parser is shared.

| Shape | `main` | branch |
|---|---|---|
| the ticket's: `g = …`, `h = &g`, `g << …` at file level | compiles | refused, line 2 |
| `@early = () -> g()` before `g << …` | compiles | refused |
| in a body, `h = &g` / `r = g()` / `run(&g)` before `g << …` | compiles | refused |
| `g << …` before `h = &g`, at file level and in a body | compiles | compiles; `[5, 7]`, `[1, 14]` (test) |
| a recursive clause, `g << …` after it | stack overflow | stack overflow: filed |
| the existing overload tests (clause_lists, overload_values) | pass | pass (full js green) |

## Sent back from review (2026-12-19)

`g << …` after a reference to `g` is refused, with its line, at file level, in a class body and
in a body, for a reference by `&g`, a call, a lambda, a guard, a named reply, a handler. Two
references are missed:

1. **One inside interpolation.** At file level it compiles; in a body it's refused with no line
   (an interpolation's identifiers carry no `loc`).

   ```brevity
   g = () -> 5
   @early = () -> "#{g()}"
   g << (n Integer) -> n
   ```

2. **A class's function referencing the file's `g` before the clause** compiles: the check walks
   each actor's own functions and init body.

   ```brevity
   g = () -> 5
   Bx = *() -> {
     @run = () -> g()
   }
   g << (n Integer) -> n
   ```

Both compile on `main` and the branch, wrongly.

### Before readying again

1. A reference inside interpolation counted, its line taken from its statement where it has
   none: refused at file level, and in a body with the line.
2. A nested class's references to the enclosing actor's overload counted.
3. A compile-error test for each.

## Closed (2026-12-29)

Merged into `a-name-can-be-bound-to-something-else-after-it-s-bound`. Its branch `t/an-overload-is-extended-only-before-it-s-referenced` is kept until
that ticket lands: don't delete it.
