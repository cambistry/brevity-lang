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

## Who builds it (2026-12-06)

The user moved this ticket and `a-param-destructures-a-type-s-fields-by-spread` back to Queued, in
that order (11:50): this station builds the type pattern here, the param form for a type's value
included; that ticket then adds only what's left of its own.

## Blocked

Waits on the user (2026-12-06): what an actor's named keys bind, for `f = (i Class(:meth, :const)) -> …`.
Its pattern lowers to `:meth, :const = i`, and that form exists only for a dependency (`use`,
`(:div, ...) = HTML`): its members are routed statically (validate.js, destructuredMembers). For a
local or param instance (`c Counter`), nothing binds: `(c Counter) -> { :get = c; return get() }`
compiles and fails at run time ("count": "error") on js, erlang and rust; with two keys,
`return get() + n` asks for a type annotation.
- Question: for an instance `i`, does `:meth` bind a function that messages `i` (`meth()` is
  `i.meth()`), and does `:const` read `@const` once at the bind, or each time it's named?
- Leaning: `:meth` is `i.meth` (a call sends to `i`); `:const` is read once, as any bind; a cell
  (`@value *Integer`) too. Or: defer the form (a compile error until it's built) and file it.

Done (WIP commit on `t/nested-destructuring-in-params`): type patterns parse in a param's type slot
(named or alone, `=` its default) and on a bind's left (`src/parser.js`: `typePatternAt`,
`parseTypePattern`, `parseDestructureItems`/`parseDestructureSource` split out), lowered in
`src/type_patterns.js` to `p T` + `x, y = ...p` (a declared type, by spread) or `x, y = o` (an
Object, an actor), in actors and in a type's own namespace. Errors name the pattern (wrong type:
type_value_reads.js; arity: validate.js). Rust reads an Object param (a Value) as a BvObject in a
destructure (statements.js). `__tests__/destructure/type_patterns.test.js`: all green on js, erlang,
rust except the `count` step (the actor's keys).

Next: a pattern in a type's `as` clause (`as Text = (Label(t)) -> "<#{t}>"`) isn't lowered yet:
`'t' is not defined` (the walk reaches the namespace's functions, not its `as` clauses); fix it,
with a test of `a-param-destructures-a-type-s-fields-by-spread`'s two forms. Build or refuse the
actor's keys per the answer; the full js project, `npm run test`; note the
decisions in `notes/` (the note is still the user's untracked file in the main checkout).

