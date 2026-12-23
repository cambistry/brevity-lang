---
created: 2026-12-23
blocked: design
---
# `Tuple` is no type

The user, 2026-12-23, rejecting both `notes/a-tuple-of-types-is-a-type-2026-12-22.md` (never
committed) and, in `notes/tuple-is-the-supertype-of-terms-2026-12-19.md`, "`Tuple(…)` builds a tuple
a name holds. If a tuple is bound, it has a type: `Tuple`" and "`Tuple` is the supertype of every
term".

## Decision (the user)

- **A tuple of types is not a type in and of itself.** A shape `(a: Integer, b: Text)` is never a
  name's type.
- **`Tuple` is retired:** no type, no constructor, no word that composes or forces a tuple. It
  never appears in Plover: no `ty` on the wire is `Tuple`.
- **A tuple is forced by the spread operator in a destructure:** `...t = two()`,
  `a, :k, ...more = two()`.

## Today (main, 0a85a7fb6)

- Source: `Tuple` as a written type throws a dedicated `'Tuple' is not a type`
  (src/parser.js:1020, not in `typeOnly` position); `Tuple(…)` is not defined. Both tested in
  `__tests__/front/core_types/`. Per memory/compiler.md (no detectors for non-forms) the dedicated
  check goes; the tests stay, asserting only that the form errors.
- Typer: `'Tuple'` is a type it hands out (src/typing.js `TUPLE`; `ObjectMerge` types as
  `'Tuple'`), and the held form read back as a type (src/shape_holds.js), ~140 reads across src/.
- Wire: `'Tuple'` is an `ENC_KINDS` tag (src/codegen/ty_tags.js), taken by the runtime tag of an
  `Anything` slot holding a tuple (`_bvTyOf`, `bv_ty_of`); js `_bvTupleTags`
  (src/codegen/javascript/preambles.js:596) fills a `Tuple` tag from the value's shape at send.
- `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding` (Blocked) tried the whole-or-one
  read as `bindTy(s) === 'Tuple'`; that read changes with this ticket.

## Want

- No `'Tuple'` anywhere a type is: the typer, the tree's contract, codegen, the runtimes, `ty`.
- A name bound by a spread destructure holds its tuple; every slot of it typed
  (notes/every-name-is-typed-2026-12-08.md), its `ty` the slots' (`ty: { a: 'Integer' }`, the
  collapse rule), which describes the tuple without being a type.
- `f(...t)` and a lone `...t` structuring nothing are refused (an ordinary parse error, a `front`
  test); `f(t)` spreads `t` into the args, on every target. No test spreads into a call today.
- A new dated note superseding the parts of the 2026-12-16 and 2026-12-19 notes named above.

## Decisions (the user, 2026-12-23)

1. **A tuple in an `Anything` slot goes out tagged slot by slot,** its `ty` its slots' (the
   collapse rule: `ty: { a: 'Integer', b: 'Text' }`), never `Tuple`.
2. **A term has no supertype.** It is destructured only by spread
   (notes/a-type-value-destructures-only-by-spread-2026-12-05.md). `Term` and/or `Type` may be
   added as supertypes later; not in this ticket.
3. **A name bound by a spread destructure is nothing special: it is a tuple.** A tuple spreads into
   args by standing there: `f(t)` passes `t`'s slots as `f`'s args.
   - **Spread is valid only in structuring:** `...a, ...b`, `(x, y, ...z)`, `return ...t, z: 3`, a
     destructure's rest (`a, :k, ...more = two()`). `f(...t)` is not valid syntax, nor is a lone
     `...t` that structures nothing (`x, :k = ...t` is `x, :k = t`).
   - So the 2026-12-19 note's `f(...t)` and `x, :k = ...t` are superseded too.

## Blocked

**Question: a rest param `(...xs)`, with `Tuple` gone.** Left open in
notes/tuple-is-the-supertype-of-terms-2026-12-19.md (Open 2, "`Tuple` or List?"; the user earlier
that day: "`...args` → List"). Today it is typed `Tuple` (src/typing.js `if (p.rest) return TUPLE`)
and `__tests__/functions/rest_param_whole.test.js` replies it whole, tagged as its args came
(`re: [5, 'y'], ty: ['Integer', 'Text']`, named args kept).
- **A. A List** (`...args` → List): positional args only, one element type; `rest_param_whole`'s
  mixed and named cases refused, or typed `List[Integer | Text]`.
- **B. A tuple, its slots its caller's args:** typed per call, read or forwarded whole, each slot
  tagged as it came. Named args kept. The typer carries it as the args' shape at each call,
  never `Tuple`.
- **C. Rest params go:** a tuple is forced only by a spread destructure (`...t = args`), so a
  function taking any args is `(...)`-less.
Leaning **B**, which keeps `rest_param_whole`; asking because it sets what a rest param's `ty`
is on the wire (central design).

**Readings to confirm** (the notes, applied; no code yet):
1. `a = (1, k: "a")` binds `a` its one value, `1` (a-type-value-destructures-only-by-spread
   2026-12-05: "`x = (1, k: 2)` \ 1"); today it binds the shape, and `__tests__/front/bind.test.js`
   holds that from the uncommitted 2026-12-22 note. That case changes to `a Integer`.
2. A term still destructures by spread, `x, y = ...t` (2026-12-05 stands, the new note's "A term
   ... is destructured only by spread"): a spread that feeds a destructure structures, so it isn't
   the lone `...t` the note refuses. The refused lone form is `x, :k = ...t` with `t` a tuple.
3. `...t = two()` is new syntax: it doesn't parse today ("got EQUALS"). `a, ...more = two()` parses
   and types `more` `Tuple`; `more` takes the rest's shape.
4. `merge` (`...a, z: 3`) types as the merged shape, not `Tuple`.

Probed on main 7a7073a6b (front end, `compileTree`): spread bind, rest destructure, rest param,
`f(t)`, `f(...t)`, term spread, merge. Nothing on the branch.
