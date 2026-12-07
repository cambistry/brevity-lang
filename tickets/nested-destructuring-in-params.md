---
created: 2026-11-29
commit: https://github.com/cambistry/brevity-lang/commit/4e70af6dca66c472e89b0488fd38fb838a66538d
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

## Who builds it (2026-12-06)

The user moved this ticket and `a-param-destructures-a-type-s-fields-by-spread` back to Queued, in
that order (11:50): this station builds the type pattern here, the param form for a type's value
included; that ticket then adds only what's left of its own.

## Decision: an actor's keys (2026-12-06, the user)

For an actor value `i` (a param or local, not a dependency), `i Class(:meth, :const)` and
`:meth, :const = i` bind:
- `meth`: a function that sends to `i`, `meth(…)` being `i.meth(…)`.
- `const`: read live, each mention reading `i`'s `@const` again, not once at the bind.

State before resuming (WIP commit b3f7ea09 on `t/nested-destructuring-in-params`): type patterns
parse and lower (`src/type_patterns.js`), green on js, erlang and rust but for the actor's keys
(`count` in `__tests__/destructure/type_patterns.test.js`). Also still to do: a pattern in a type's
`as` clause (`as Text = (Label(t)) -> "<#{t}>"`) isn't lowered (`'t' is not defined`); test
`a-param-destructures-a-type-s-fields-by-spread`'s two forms with it.
