# A constructor is a function returning an actor; `*{ … }` is `actor { … }` — 2026-12-19

Decided (the user), 2026-12-19. Replaces `constructor-star-prefix-2026-11-25.md` (deleted): the
star leading the params (`C = *(params) { … }`) and `C = *{ … }` as a constructor are not forms.
Builds on `actor-literal-2026-11-17.md`, `actors-not-classes-2026-11-18.md` and
`actor-is-spawn-2026-12-04.md`.

## Decision

```brevity
C = (seed Integer) -> *{ … }        // a constructor
C = (seed Integer) -> actor { … }   // the same
C = () -> *{ … }                    // a constructor with no params
S = *{ … }                          // a singleton: S = actor { … }
f = { … }                           // a function with no params, as before
```

- **`*{ … }` is `actor { … }`:** an actor literal. Evaluating it makes an actor. Bound at file
  level (`S = *{ … }`), it's a singleton; calling it (`S()`) is an error, since it isn't a
  function.
- **A constructor is a function, and anything that returns a new actor is one:** a class, with
  the family checks (`C::x`, `k C` taking only actors `C` built) and a constructor's service
  document. `(p) -> *{ … }`, and a block body that returns one, `(p) -> { setup = …; *{ … } }`.
- **Each evaluation makes a new actor,** and the literal closes over the call: the actor reads the
  function's params and locals, as an instance reads its constructor's params.
- **`()` or a single-token param comes before `->`,** for constructors as for every function. A
  bare `-> *{ … }` is not a form.
- **`{ … }` alone is still a function.**
- **Composition is unchanged; only the constructor's spelling is.** `C = (n Integer) -> *{ … } ^
  { … }` gives the class a class block, as the old form did; a subclass is
  `D = C ^ (k Integer) -> *{ super(k) }`; `T = actor { … } ^ () -> *{ … }` a singleton, then a
  constructor over it.
- **Where a constructor lands names its class,** as before: assigned to a name (`C = …`), as an
  actor's `new` (`new = (p) -> *{ … }`), or as a layer.
- **The type notation reads the same way:** `k (seed Integer) -> *{ get () -> (Integer) }`, a
  function answering an actor of that interface.
- **The lineal header is unchanged for now** (`*`, params one per line, `*`); it's to be revisited.

## Why

- **One meaning for `*` before a brace:** an actor, as `*Integer` is a cell and `*Point(1, 2)` an
  actor of a value's shape. A constructor no longer gives the star a second job.
- **The constructor is what it says:** a function that answers a new actor. The sugar and the
  semantics are one form, and `(…) -> *{ … }` reads as what it is in source and in a type.
- **`port { … }` is the same kind of expression** (`addresses-are-rooted-at-the-file-2026-12-19.md`):
  `port` and `*` each make something, after `->` or anywhere an expression stands.

## What the build needs

Today only `C = *(n Integer) -> { … }` compiles; `(n Integer) -> actor { … }`, `(n Integer) ->
*{ … }` and an actor literal in a function body are parse errors.

1. An actor literal as a value: after `->`, and as a body's value.
2. A literal closing over the call.
3. A new actor per evaluation, unlike a singleton, made once with its enclosing actor.
4. Every `C = *{ … }` and `*(…) { … }` in source, tests and fixtures respelled.

## Open

- **Whether the arrow may be left out** after params (`C = (n Integer) *{ … }`).
- **Overload clauses** (`@C = …`, `C << …`) presumably follow.
