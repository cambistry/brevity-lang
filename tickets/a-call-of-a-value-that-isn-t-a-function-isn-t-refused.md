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
