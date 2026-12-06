---
created: 2026-11-29
---
# Nested destructuring in params

fn = ((x, y) = point Point) {}
fn = ((x, y) Point = point) {} \ not sure about this one
fn = ((x, y) Point) {} 
fn = ((x, y)) {} \ kinda fights against parenthesis transparency, but maybe
etc

## Decision (2026-12-06, the user)

A type pattern: the type applied to a pattern, `Point(x, y)`, opens a value of that type. In a
param it sits in the type slot, so the param's name binds the whole. In full:
`notes/type-patterns-2026-12-06.md`.

```brevity
f = (point Point(x, y)) -> …            \ whole and fields
f = (Point(x, y)) -> …                  \ fields alone
f = (p Point(x, _)) -> …                \ _ and ... as in any destructure
f = (i Class(:meth, :const)) -> …       \ an actor's named keys
f = (o Object(x, y), z) -> …            \ an Object arg among others
f = (p Point(x, y) = origin) -> …       \ = stays the default
Point(x, y) = p                         \ the same in a body
```

- `((x, y))` alone is `(x, y)` (parentheses are transparent); `((x, y) = point …)` isn't a form,
  since a param's `=` is its default.
- Open, in the note: the spread beside it (leaning: both stay), `(x, y) Point` (leaning: not a
  form), a type pattern with its type inferred, a word for a type's own name.
- Next: the parser's pattern in a param's type slot and on a bind's left, binding on js, erlang
  and rust (each target's destructure code), errors (wrong type, arity), tests per form.

## Blocked

Waits on the user (2026-12-06): who builds the type pattern. `a-param-destructures-a-type-s-fields-by-spread`
is in WIP at Christophers-MacBook-Pro-3 since 18:57; under the decision its form is `(T(r))`,
the same pattern in a param's type slot this ticket builds (`notes/type-patterns-2026-12-06.md`).
Leaning: that station builds the param pattern for a type's value there; this ticket then adds
what's left (an Object's and a class's patterns, `Point(x, y) = p` in a body, the errors), on
its branch once it lands. Or this one builds it all and that ticket closes with it.

Done: nothing (no branch). `notes/type-patterns-2026-12-06.md` is still uncommitted in the main
checkout.
