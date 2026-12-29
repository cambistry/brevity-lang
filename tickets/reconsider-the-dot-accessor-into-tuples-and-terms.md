---
created: 2026-12-16
---
# Investigate: the dot accessor into tuples, and perhaps terms

The user, 2026-12-16, doubtful of `o.a` on a tuple, and of `p.x` on a term ("though that way
lies madness"). A design question: whether a tuple's (or a term's) value is read by a dot, or only
by a destructure.

Expect: no accessor on a tuple, the plan of 2026-12-24 (last section). A term's `p.x` isn't decided.

## Today

Both work on `main`. A tuple (`__tests__/core_types/tuple_parens.test.js`, `@read`):

```brevity
o = (n, a: "x")
return a: o.a           \ "x"
```

A term's field (`term Point(x: Integer, y: Integer)`, `p.x`) is used throughout the tests and the
board. The tuple read comes from `notes/object-model-2026-12-02.md` ("a read of an absent field
(`o.a`) is `null`"); `tuple-is-a-form-2026-12-07.md` says "Taking values out is a destructure"
without revoking it.

## For keeping it (from the review discussion, 2026-12-16)

- **Replies are tuples,** and taking one value from one is the common case:
  `r = Git.run!(…)` then `r.code`, against `:code, :err = Git.run!(…)`. A destructure costs a line
  and a name used once, and can't stand inline: `fn(x.a)` becomes `:a = x` then `fn(a)`.
- **A term is a tuple with a name and constraints:** refusing `x.a` on a tuple while `p.x` works on
  a term makes the same read depend on whether the shape is named.

## Compilation, if the dot stays

- **A known shape can compile `x.a` to a fixed slot,** as `:a = x` does: every name is typed
  (`every-name-is-typed-2026-12-08.md`), so `x = (a: 1, b: 2)` has a known shape and no lookup is
  needed. A raw shape can no longer type a name or a union member
  (`a-tuple-shape-types-only-a-function-2026-12-16.md`), which removes the shape unions.
- **A field the shape lacks** would then be a compile error, not `null` (the 12-02 rule assumed an
  open shape).
- **What fights slot reduction is computed keys** (`Object.get(o, k)`), not the dot:
  `retire-the-object-namespace-s-remnants`.
- Through `Anything`, a field read needs `as` first, which names a type.

## To decide

1. A tuple's value by `x.a`, or by destructure only.
2. The same for a term's field, `p.x`, and what replaces it if not (a destructure, a positional
   read).
3. A field the shape lacks: a compile error (the leaning) or `null`.
4. A chain on a call's reply (`Git.run!(…).code`), if the dot stays.

Settle in a dated note; a build ticket follows.

## The user, 2026-12-24 (review of `an-untyped-rest-param-is-refused`)

Expect: (the plan) no accessors on tuples, square brackets included (`t.k`, `t[0]`, `t["k"]`).
Destructure only.

What the removal takes with it:
- typing of `t["k"]` (src/typing.js, IndexExpr; that branch);
- rust's bind of `t[0]` / `t["k"]` as a Value (src/codegen/rust/statements.js);
- `structure`'s `x Text = args[1]`.

Problem, today: an index read escapes the typed-bind check: `x Text = t[0]` compiles, and js and
erlang reply `re: 1, ty: 'Text'`. Removing the read closes it.
