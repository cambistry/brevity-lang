---
created: 2026-12-17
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

## Blocked

Waits on `a-file-level-destructure-of-a-tuple-local-asks-a-type-for-a-hidden-name` (Review)
landing: its typing change (`cellValue`, src/typing.js: a file-level bind with no type written is
its value's) is this ticket's second item, "a file-level tuple bind carries its shape's type".
Done again here it would put that ticket's work in this tree.

Done, on `t/a-call-of-a-value-that-isn-t-a-function-isn-t-refused` (WIP commit):
- `src/typing.js`, where a call's callee is typed: a callee typed as a value (`Integer`, `Text`,
  `Boolean`, `Decimal`, `Float`, `Blob`, `GraphemeText`, `Timestamp`, `Duration`, a tuple) is
  refused, "'count' is an Integer, which isn't called", "'t' is a tuple, which isn't called". A
  function, `Function`, an actor, `Anything` stay callable; a List keeps its own message
  (src/validate.js).
- Compile-error tests (`functions/clause_lists.test.js`, "a value that isn't a function is not
  called"): a file-level Integer, a Text and a tuple bound in a body, a tuple holding a function.
  The full js project is green.
- With that ticket's typing change applied (by hand, not committed), `pair = (3, "a")` then
  `pair(n)`, and `mixed = (&g, 3)` then `mixed(n)`, are refused: "'pair' is a tuple, which isn't
  called".

Next, once it lands: `git rebase main` in the worktree; add the file-level `pair(n)` and
`mixed(n)` cases to that describe; the self-review's Probed table (`main` beside the branch, each
shape, js, erlang, rust); ready with the full suite.
