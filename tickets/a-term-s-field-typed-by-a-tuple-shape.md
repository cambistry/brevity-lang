---
created: 2026-12-16
---
# Decide: whether a term's field can be typed by a tuple shape

Follow-up of `a-bound-name-is-never-typed-by-a-raw-tuple-shape`.

Today: on `main` after it, this still compiles on js, erlang and rust:

```brevity
term T(p: (Integer, Integer))
```

The field `p` is typed by a raw shape.

Expect: not decided. The rule (`notes/a-tuple-shape-types-only-a-function-2026-12-16.md`)
refuses a bound name typed so, a tuple a name holds taking a formal type; the user's words also say
"outside of a term or other formal type definition, you can't have a type-defined tuple", which
may allow it inside a term.

Decide: one of these, the user's call:

- **Refused,** as any bound name: the field takes a type of its own,
  `term Pair(Integer, Integer)` then `term T(p: Pair)`.
- **Allowed:** a term is the formal definition, its fields part of it.

Problem: beside it, `x = (n, n + 1) as (Integer, Integer)` is refused, rightly (an ad hoc type in
tuple form), but with the message for a call's several values ("a bind takes one value, and 'as' a
tuple shape makes no several values one; take them apart").

Expect: where the value `as` reads is one tuple, the shape-type message fits: "'x … as (Integer,
Integer)': a name isn't typed by a tuple shape, …".

Settled since, so not today's behaviour (see the note at the end). Also missed by the refusal then
(found reviewing `overloads-are-tuples-a-the-paren-syntax`, 2026-12-16): a name typed by the empty
shape. `x () = ()` compiles (js runs it; erlang `ex: "'x': the destructure got 0 values for 1"`;
rust "internal: a value reached rust codegen with no type"), and `c *() = ()` compiles; `main` takes
`x () = 5` too. Under the rule a raw shape, the empty one included, types no name: both should be
refused.

## Work

- Once decided: the term field refused (one source per case: positional, named) or a test that it
  stands, on every target.
- `as` a shape on a tuple value: the shape-type message; a call's several values keep theirs.

## Note (2026-12-16)

`x ()` and `c *()` are refused by `overloads-are-tuples-a-the-paren-syntax` (accepted): no longer
this ticket's. The paragraph above on them is their history.
