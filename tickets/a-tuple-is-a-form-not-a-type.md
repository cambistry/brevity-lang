---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/commit/700bc7d089e614360c0036633904f68e7d1be5d8
---
# A tuple is a form, not a type

Build `notes/tuple-is-a-form-2026-12-07.md` (the user, 2026-12-07). Follows
`rename-brevity-object-to-tuple` (on `origin/main`) and
`parens-build-a-tuple-in-an-argument-and-an-annotated-bind`.

- No type named `Tuple`: `o Tuple`, `...args Tuple`, `as Tuple` fail as an unknown type does. No
  `Tuple(…)` constructor: parens build a tuple.
- A tuple has no address: a cell, ref param or local ref typed by a shape (`pos *(x: Integer,
  y: Integer)`) is a compile error. A named type (`type Pos(x: Integer, y: Integer)`, `pos *Pos`)
  is the way. No open-shape type: an unknown shape is only a rest param's, or a local's bound
  from it or from a computed `Tuple.put`.
- ~~`Tuple.*` stays a namespace~~: see the decision below.
- The open representation (`notes/object-model-2026-12-02.md`) is left at the edges: rest params,
  computed `put` on a local, the wire. Remove what held it in cells and typed slots.
- Tests holding a tuple cell today: `__tests__/cam_test/get.test.js:100` (`o *Object`) and
  `__tests__/core_types/object_put_get.test.js:10` (`obj *Object`). Rewrite them as a named type,
  or a `List[(Text, Text)]` for computed keys, and add the compile errors. Every target and opre;
  errors, `LANGUAGE_OVERVIEW.md`, `LANGUAGE_FEATURES.md`.
- `a-tuple-s-wire-tag-is-its-shape` (Review) names a tuple cell's read as a place the name goes out;
  that case is gone.


## Decision (2026-12-07, the user)

**No computed key on a tuple** (as `there-should-be-no-tuple-type-in-brevity-it-is-a-language`
decided, which this ticket folds in): `Tuple.put`, `Tuple.get`, `Tuple.has` go, with nothing in
their place. Code that needs one uses a declared type, a `List[(Text, Text)]`, or Map when it
comes. The note's "`Tuple.*` stays a namespace" is corrected to match. With no namespace left
there is no open shape from a computed `put`: an unknown shape is only a rest param's.

## Decision (2026-12-07, the user): a bind of a tuple literal

The literal is a value wherever one stands, a bind's right side included: `a = (x: 1, y: 2)`
binds the tuple, typed by its shape `(x: Integer, y: Integer)`, as `b = (...a, z: 3)` binds the
changed one. Taking values out is a destructure: `x, y = (1, 2)`, `:x = a`. `x = ...v` keeps
its one-value read; `(5)` is `5`. Tests' `a Tuple = …` become `a = …`.

## From `spread-and-rest-build-a-changed-tuple` (2026-12-07)

That branch types a changed tuple by its shape where its parts' shapes are known, and falls back
to the `Tuple` type where one isn't (`src/as_check.js`: `mergedShape(…) ?? 'Tuple'` for
`b = (...a, z: 3)`; `lowerRest`'s `'Tuple'` for a rest whose source's shape is unknown, and for a
non-name source bound whole first). With the type gone, each fallback needs a home:

- A spread of a value of unknown shape: only a rest param (`(...args)`) or a local bound from it
  or from a computed `Tuple.put` has one. The changed tuple is then a local of unknown shape too,
  bound untyped as they are; it holds the open representation.
- A rest (`:k, ...rest = a`) of such a value: the same.
- A non-name source of a rest (`:j, ...r = f()`): bound first as the reply's shape, which an own
  call's is known; a reply of unknown shape is as above.

Every place `'Tuple'` is used as a type encoding (`typeNameEnc`, the runtimes' tags) is to go;
search for it once that branch has landed.

## Accepted (the user, 2026-12-07)

Land after `spread-and-rest-build-a-changed-tuple`: both change `src/as_check.js`, `src/parser.js`
and the js, erlang and rust runtimes. Rebase this branch onto `main` with spread in, resolve, and
run the full suite before it lands; then check spread's `'Tuple'` fallbacks (above) fit `Tuple` as
the compiler's own name, never written.
