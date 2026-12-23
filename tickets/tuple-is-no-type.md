---
created: 2026-12-23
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

## Decisions (the user, 2026-12-23, answering the Blocked section)

4. **A rest param `(...xs)` is a tuple of its caller's args** (option B): its slots typed per call as
   its caller's args are, never `Tuple`; read or forwarded whole, each slot tagged as it came; named args
   kept. `__tests__/functions/rest_param_whole.test.js` stands.
5. **A List conversion is explicit:** a rest param, a tuple, is never taken as a List implicitly.
6. **The readings stand:**
   - `a = (1, k: "a")` would bind `a` its one value, `1`, but is a compile error: the `k` value
     is created and abandoned (the user, 2026-12-23). A bind of a written tuple takes its one
     positional; a named value written there, which nothing receives, is refused. So
     `p = (a: 1, b: "x")` is refused too; a tuple is held only by `...p = …`. `bind.test.js`'s
     `p` cases change.
   - A term destructures by spread, `x, y = ...t`: a term needs `...` to be taken as a raw
     tuple (the user, 2026-12-23). The lone spread refused is a tuple's, `x, :k = ...t`.
   - `...t = two()` is new syntax, the generic way to force a tuple from any value (the user,
     2026-12-23): a call's reply, a written tuple, a term's fields, one value.
   - A tuple is no type, so nothing makes it "typed": its slots are. `more` in
     `a, ...more = two()` holds the slots left, each typed; a merge (`...a, z: 3`) is a tuple of
     the merged slots, each typed (the user, 2026-12-23). Its `ty` is its slots'.
