---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-value-bound-again-at-file-level-is-an-internal-error
---
# A value bound again at file level is an internal error

Found settling `a-function-passed-to-another-file-actor-is-refused-unhandled` (2026-12-18), on
`main` (2bfac507):

```brevity
g = 5
fn = () -> g
x = fn()
g = 6
@go = () -> fn()
```

Compiling gives "internal: 'g' was bound with no type".

Decided (the user, 2026-12-18): **legal.** The first binding is typed by inference (`g Integer`),
the second checked against it, as a body's rebinding is. Taken as in a handler (where `g = 5`,
`fn = () -> g`, `g = 6`, `fn()` replies 5): `fn` reads `g` as bound where `fn` is made, so `x` and
`go` are 5; a handler reading `g` itself reads the last binding, 6.

## Want

- The program above compiles and `go` replies 5, `x` is 5, and a handler `@g = () -> g` replies
  6: a runtime test on every target.
- `g = 6` after `g = 5` is checked against the inferred type: `g = "a"` is a compile error, as in
  a body.

## Done

- **The internal error:** the body's rebind check (`bindName`, src/validate.js) took a file bind's
  type from `typeNameEnc` whenever the bind was a `TypedAssign`; a file's `g = 5` reaches it as one
  with no type written, so `g` was recorded untyped. A bind with no type written takes its value's.
  `g = "a"` after it is refused in the rebind's words.
- **What reads which bind:** `lowerFileRebinds` (src/validate.js), before names are resolved. For
  a file-level name bound more than once, each bind but the last becomes a cell of its own
  (`__rb1_g`, its declaration with it). The functions made between it and the next bind, and the
  next bind's own value (`g = g + 1`), read that cell; the last bind keeps the name. A function
  whose param is the name reads its param; a reply's named shorthand (`return :g`) keeps its
  label. File binds (`assign`, `typedAssign`, carried onto the cell's `StateAssign`) and
  `functionDecl` keep the line they were read on (src/parser.js `located`); a function's line is
  its last.
- **Taken as the rule for every function, a handler too:** each reads the bind in force where
  it's written. The decision's handler (`@g = () -> g`, after the rebind) reads `6`; a handler
  written between the binds would read the first: filed as `decide-which-bind-a-handler-written-between-two-binds-of-a-file-name-reads` (To Do).

Tests: `__tests__/operators/file_level_rebind.test.js`, every target: the ticket's program (`go`
and `x` 5, `@g` 6); the next bind reading the one before, a param of the name, `return :g`, a
named arg, a List rebound; `g = "a"` refused.

Filed: `a-file-level-name-bound-to-a-list-is-typed-list-of-anything` (To Do). `xs = [1]`,
`xs = ["a"]` at file level still compiles: the cell is declared `List[Anything]`.

### Probed

| Shape, at file level | `main` | branch js / erlang / rust |
|---|---|---|
| the ticket's: `g = 5`, `fn = () -> g`, `x = fn()`, `g = 6` | internal error | `go` 5, `x` 5, `@g` 6 |
| `g = 5`, `g = "a"` | internal error | refused |
| `g = 5`, `g = g + 1` | internal error | `6` |
| `h = (g Integer) -> g * 10` between the binds | internal error | `30` |
| `k = () -> { return :g }` between the binds | internal error | `{ g: 5 }` |
| `xs = [1]`, `xs = [2, 3]` | internal error | `[2, 3]` |
| `xs = [1]`, `xs = ["a"]` | internal error | compiles: filed |
| a name bound once (the rest of the suite) | unchanged | full js green |

## Sent back from review (2026-12-19)

**Decided (the user, 2026-12-19): every function reads the bind in force where it's written**,
a handler included. A handler written between two binds reads the first; one written after the
last reads the last.

1. **A class's function doesn't follow it:** written between the binds, it reads the last.

   ```brevity
   g = 5
   K = *{
     @m = { return g }
   }
   g = 7
   @k = { return K().m() }
   ```

   `k` replies `7` on every target; by the decision, `5`.

2. **Conflict with `a-split-declaration-skips-its-type-and-order-checks`** (sent back today; both
   change file-level rebinds). Its parser change declares a file cell once ("a name bound again
   is a rebind"), which trips this branch's guard (`decls.length !== list.length`): with both,
   `lowerFileRebinds` does nothing. Both applied: the ticket's `go` replies `6` (decided `5`),
   `fn2` `7` (want `6`), `"v#{g}"` gives `"v7"`. Split-decl's `written(s) ?? firstType` subsumes
   this branch's `bindName` change; the hidden-cell lowering is this branch's alone.

3. **Only scalars are refused at file level:** a term, an actor, a value to an actor changing
   type compile (`a-rebind-of-another-type-is-refused-everywhere`'s file-level clause). File-level
   `h = &f` twice and `k = Box` twice compile here, against the decision that a function is never
   bound again (`a-function-bound-again-in-a-body-compiles`).
4. Nit: the same misplaced `checkLateNameBinds` doc comment as `a-function-bound-again-in-a-body-compiles`.

### Before readying again

1. A class's function reads the bind in force where it's written: `k` above replies `5`, a
   runtime test every target.
2. Whichever of this and `a-split-declaration-skips-its-type-and-order-checks` lands second
   rebases onto the other; `lowerFileRebinds` works with one declaration per name, and this
   ticket's runtime test replies as decided with both.
3. A function bound again at file level refused (the decision), or left to
   `a-function-bound-again-in-a-body-compiles` and named.
4. The comment's placement.

### Answered (2026-12-21)

1. **A class's function reads the bind in force where it's written.** `lowerFileRebinds` takes
   each actor declared in the file (a class, a singleton, one nested in them) at its last line, as
   a function is. One between two binds reads the earlier bind's cell, unless it has a name of its
   own of that spelling: a cell or a constructor param. Test, every target: a class and a singleton
   between the binds read `5`, a class after them `6`, a class with its own `g` its own.
2. **`a-split-declaration-skips-its-type-and-order-checks`** hasn't landed (Exterminate). This
   branch is rebased onto `main` (af01473c2), so that ticket is the one to rebase onto this one
   when it's worked.
3. **A function bound again at file level** is left to `a-function-bound-again-in-a-body-compiles`
   (Exterminate), which takes the decision that a function is never bound again. A term, an actor
   or a value to an actor changing type at file level are `a-rebind-of-another-type-is-refused-everywhere`'s
   file-level clause.
4. The `checkLateNameBinds` comment is above its function, and its backticks unescaped.

Rebased: two conflicts in `src/validate.js` with `main`'s `retagFunctionReplies`, which landed at
the same spot. Both kept.

Probed beside it, `main` (af01473c2) and the branch, js / erlang / rust, `g = 5` … `g = 7`:

| shape between the binds | main | branch |
|---|---|---|
| a class's function (`K().m()`) | internal error | 5 / 5 / 5 |
| a singleton's function | internal error | 5 / 5 / 5 |
| a class with a constructor param `g` (`P(40).m()`) | internal error | 40 / 40 / 40 |
| a class nested in a class | internal error | 5 / 5 / 5 |
| a lambda in a class's function | internal error | 5 / 5 / 5 |
| a class after both binds (the test, `g = g + 1`) | internal error | 6 / 6 / 6 |
