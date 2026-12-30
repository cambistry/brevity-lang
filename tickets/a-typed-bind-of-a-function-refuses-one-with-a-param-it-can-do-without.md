---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-typed-bind-of-a-function-refuses-one-with-a-param-it-can-do-without
---
# Fix: a typed bind of a function refuses one with a param it can do without

Left by the review of `a-call-s-args-are-checked-in-only-some-places` (2026-12-29): its item 4 lets a
lambda with a default serve a param's slot that gives none, and not a typed bind's.

Problem: this is refused, on `main` and on `t/the-compiler-refuses-what-doesn-t-fit`, and the message drops
the optional group:

```brevity
@go = { f () -> (Integer) = (x Integer = 1) -> x; return f() }
\ function signature mismatch: expected () -> (Integer), got (Integer) -> (Integer) (line 1)
```

## Expect

1. **A typed bind of a function type is judged as a param's slot is** (`assignable`'s `clauseFits`, which
   reads `%opt`): `@go` compiles and replies `1`. A param it can't do without is still refused.
2. **The refusal shows the function's type as written,** its optional group kept (`([Integer]) -> (Integer)`).
   Find the check saying "function signature mismatch" and why it doesn't go through `assignable`.

Tests: a `front` test of the refusal; `@go` run on every target.

## Done

On `t/the-compiler-refuses-what-doesn-t-fit`, its own commit.

- **Why it didn't go through `assignable`:** the "function signature mismatch" check was the parser's
  (`checkFunctionSignature`, src/parser.js). It wrote the lambda's signature out as text and compared
  it with the type's, so `(x Integer = 1) -> x` showed as `(Integer) -> (Integer)` and never matched
  `() -> (Integer)`. A name was matched against the parser's own map of typed binds' texts, and refused
  outright when it wasn't in it. That check is gone. The parser asks only that a lambda's params and
  reply be typed, and refuses a List written there (its message names the empty overload, `()`).
- **One judge:** `checkFunctionTypeClauses` (src/validate.js) judges the bind, and now runs right after
  typing, before calls are judged against the type: given a call, `f () -> (Integer) = (x Integer) -> x`
  is refused at the bind, not at `f()`. Its params are matched as `clauseFits` matches a slot's: a
  param with a default (`%opt`) need not be given, and a profile's optional arg needs an optional param.
  A `&g` is judged as `g`'s function (on `main` it compiled whatever `g` took). A name holding a function
  is judged by its type through `assignable`. A value that is no function (a bare name of a function
  that needs no args, which is its call; a literal; an Integer param) is refused by its type. A call
  replying a function fits by its type (`main` refused every call).
- **Message:** the function's type as written, its optional group bracketed: "'f' is declared (Text) ->
  (Integer), and this function is ([Integer]) -> (Integer)". A block's last value (`{ 100 }`) is shown
  as its reply, not `()`.
- The lambda's own type can't be judged through `assignable`: the typer gives a typed bind's lambda
  the declared type, so `fitsSig` stays the bind's judge, holding the same optional rule as `clauseFits`.
- **The mutation test**, its seed moved by this branch's new test sources, reached a hole: an empty
  block's line was held as `emptyBlock: <line>`, outside `loc`, so deleting a blank line changed the
  AST. The line now sits in a `loc` (`emptyBlock: { loc: { line } }`, src/empty_blocks.js).

### Probed

Compiled on js, erlang and rust, `main` (6d09ade4a) beside the branch; the three targets agreed on every
shape. Run on js and erlang: each shape that went from refused to compiling, and those that compile on
`main` and are refused here.

| Shape | main | branch |
|---|---|---|
| `f () -> (Integer) = (x Integer = 1) -> x; f()` (`@go`), in a handler, at file level, a cell, a local cell, a class's handler | refused, "function signature mismatch" | replies 1 (7, 8, 9, 2) on js and erlang; `@go` also in the suite on every target |
| `f (Integer) -> (Integer) = (x Integer = 1) -> x; f(4)` | compiles | replies 4 |
| `f ([Integer]) -> (Integer) = (x Integer = 3) -> x; f() + f(1)` | refused | replies 4 |
| `f (k: Integer) -> (Integer) = (k: Integer, j Integer = 2) -> k + j; f(k: 1)` | refused | replies 3 |
| `f () -> (Integer) = &g`, `g` with a default | compiles | compiles, replies 1 |
| `f () -> (Integer) = (x Integer) -> x`, `(k: Integer) -> k`, `([Integer])` given `(x Integer)`, `(Text)` given `(x Integer = 1)` | refused, "function signature mismatch" | refused, "'f' is declared …, and this function is …" |
| The same with a call `f()` after it | refused at the bind | refused at the bind (not at the call) |
| `f () -> (Integer) = &g`, `g` needing x; a local `g`; a file cell's `c *() -> (Integer) = &g` | compiles | refused, "this function is (Integer) -> (Integer)" |
| `f2 () -> (Integer) = &f`, `f = (x Text) -> { 100 }` | compiles | refused, "this function is (Text) -> (Integer)" |
| `f2 () -> (Integer) = h`, `h` a param `(Text) -> (Integer)` | refused, "'h' is not a typed function" | refused, "'h' is (Text) -> (Integer)" |
| `f2 () -> (Integer) = h`, `h () -> (Integer)` typed (bare `h` is its call) | compiles; ex "error" on js and erlang | refused, "'h()' is Integer, which isn't a function" |
| `f () -> (Integer) = g`, `g` with a default (its call) | refused | refused, "'g()' is Integer, which isn't a function" |
| `f () -> (Integer) = 5`, `= "a"`, `= n` (an Integer) | refused | refused, "… which isn't a function" |
| `f (Integer) -> (Integer) = mk()`, `mk` replying a function | refused, "got a value, which isn't a function" | replies 3 on js and erlang |
| `f () -> (Integer) = mk()`, `mk` replying `(Integer) -> (Integer)` | refused | refused, "'mk()' is (Integer) ~> (Integer)" |
| `f () -> (Integer) = h`, `h Anything` | refused | compiles, as `n Integer = h` does |
| `f (Integer) -> (Text) = (x Integer) -> x` | refused | refused |

Not probed: a function type with a rest param (`else`), judged as before; an overload by `<<` given a
default; a nullable function type (`(() -> (Integer))?`), which the check passes by as before; a cell's
type written in parens (`c *(() -> (Integer))`), which doesn't parse as a function type on either.
