---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-of-a-value-that-isn-t-a-function-isn-t-refused
---
# A call of a value that isn't a function isn't refused

Found on `overloads-are-tuples-b-the-semantics`; the same on `main`. A call is refused only of a
List; of any other value it is an internal error or compiles:

```brevity
g = (x Integer) -> x
count = 3
@a = (n Integer) -> count(n)          \ "No type for this FunctionCallExpr"
pair = (3, "a")
@b = (n Integer) -> pair(n)           \ compiles: js replies error, erlang doesn't build, rust null
mixed = (&g, 3)
@c = (n Integer) -> mixed(n)          \ the same
@d = (n Integer) -> {
  t = (3, "a")
  return t(n)                         \ "No type for this FunctionCallExpr"
}
```

A file-level tuple is typed `Anything` in the generated code (`_types`: `"~count": "Anything"`),
so a call through it isn't checked (`notes/every-name-is-typed-2026-12-08.md`: a bug). The note
`overloads-are-tuples-2026-12-15.md`: calling a value with args is an error; an overload holds only
functions (the user, 2026-12-17), so `((x Integer) -> "success", "failure")` is a tuple, and its
call is refused.

## Work

- A call of a value whose type isn't a function (or `Function`, an actor, `Anything`): "'count' is
  an Integer, which isn't called", every place above, file level and local.
- A file-level tuple bind carries its shape's type.

## Done

On `t/a-call-of-a-value-that-isn-t-a-function-isn-t-refused`, rebased onto `main` e3078268 (its rebase kept `main`'s null-guard check beside this
one, src/typing.js).

- `src/typing.js`, where a call's callee is typed: a callee typed as a value (`Integer`, `Text`,
  `Boolean`, `Decimal`, `Float`, `Blob`, `GraphemeText`, `Timestamp`, `Duration`, a tuple) is
  refused, "'count' is an Integer, which isn't called", "'t' is a tuple, which isn't called". A
  function, `Function`, an actor, `Anything` stay callable; a List keeps its own message
  (src/validate.js).
- A file-level tuple bind carries its shape's type: `a-file-level-destructure-of-a-tuple-local-asks-a-type-for-a-hidden-name`
  (landed) gave it; with it, `pair(n)` and `mixed(n)` are refused.
- Tests (`functions/clause_lists.test.js`, "a value that isn't a function is not called"): a
  file-level Integer and tuple, a tuple holding a function at file level and in a body, a Text and
  a tuple bound in a body.

### Probed

| Shape | `main` (2bfac507) | branch |
|---|---|---|
| `count = 3`, `count(n)` | "No type for this FunctionCallExpr" | "'count' is an Integer, which isn't called" |
| `pair = (3, "a")`, `pair(n)` | compiles (js error, erlang no build, rust null) | "'pair' is a tuple, which isn't called" |
| `mixed = (&g, 3)`, `mixed(n)` | compiles | "'mixed' is a tuple, which isn't called" |
| `t = (3, "a")` in a body, `t(n)` | "No type for this FunctionCallExpr" | "'t' is a tuple, which isn't called" |
| `name = "x"`, `name()` | "No type for this FunctionCallExpr" | "'name' is a Text, which isn't called" |
| `g = (x Integer) -> x`, `g(n)` | compiles | compiles |

Compiled on js; the refusal is the front end's, before any target.
