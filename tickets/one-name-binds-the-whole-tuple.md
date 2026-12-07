---
created: 2026-12-06
---
# One name binds the whole Tuple

From review of `an-object-built-in-a-reply-goes-out-unencoded` (accepted 2026-12-06). The user:
`o = Object(k, b: k + 1)` giving `k` "sure does look weird … what is the use of the `b: k + 1`
part if it is just ditched?"

## Decision (the user, 2026-12-06): (a)

One name, bare or in parentheses, binds the whole value. A one-value Tuple is that value. A
destructure takes a comma (or a type pattern, `notes/type-patterns-2026-12-06.md`).
Parentheses stay transparent: `(x) = v` is `x = v`.

```brevity
o = k, b: k + 1           \ the whole Tuple
o = (k, b: k + 1)         \ the same
(o) = (k, b: k + 1)       \ the same: parentheses are transparent
x = (1)                   \ 1: a one-value Tuple is its value
x = 1, 2                  \ the whole Tuple
x = (a: 1)                \ the whole Tuple
x, ... = 1, k: 2          \ 1
x, _ = 1, 2               \ 1
x, :k = 1, k: 2           \ 1, 2
r = f()                   \ f's whole reply; one positional value alone, that value
```

Supersedes, in `notes/a-type-value-destructures-only-by-spread-2026-12-05.md` ("An Object
accounts for every positional slot"): `x = Object(1, 2)` / `x = (1, 2)` an Arity mismatch,
`x = (1, k: 2)` taking `1`, `x = (a: 1)` an Arity mismatch, `(x) = 1, 2` an Arity mismatch.
"Every positional value is taken by a name, `_`, or a `...`" holds for a destructure (a comma).

## Open

- A typed one-name bind, `x Integer = (1, k: 2)`: the whole (a type mismatch), or its positional?
- A declared type's value bound to one name is a copy already (`x = t`); unchanged.

## Work

- Settle with `a-bind-evaluates-to-its-left-hand-side` (Review): what a bind evaluates to.
- The bind on js, erlang and rust; a bare name bound to a call's reply with named parts.
- Tests: the cases above; `__tests__/core_types/object_reply_built.test.js`'s `g` replies
  `[4, { b: 5 }]`; `structure_literal.test.js` and every test that relies on a one-name bind
  taking the positional.
- A note superseding the passages above.
