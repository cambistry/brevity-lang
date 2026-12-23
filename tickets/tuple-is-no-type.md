---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/commit/e3a39abd1b8b402097aba0bcf3f15827d58165ab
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

## Done

The source rules; `'Tuple'` as the compiler's own type is split out to
`no-tuple-in-the-typer-codegen-runtimes-or-wire` (top of Queued): the rest param typed per call
(decision 4) needs per-call substitution in the typer, and with it ~150 `'Tuple'` reads and 175
`held`/`heldTy` calls across the three codegens and runtimes.

- **A bind takes one value** (`src/validate.js` `checkWrittenTupleBinds`, first in
  `validateProgram`): a written tuple's named value is refused as made and abandoned, several
  positionals as several values, a spread as a tuple spread; an overload `h = (&f, &g)` and a
  declared bind are not its. File level, a class's function, a lambda alike.
- **`...t = v`** (`src/parser.js` `parseDestructureAssign`, `isDestructureStart`, the top-level
  dispatch): a tuple written out is a bind of it (`holdsTuple`); any other value the destructure of
  its rest alone. One value is its one slot (`src/as_check.js` `lowerRest`). At file level, one
  cell holding the value whole (`lowerBodyDestructures`), typed by its value (`src/typing.js`).
- **A rest's slots typed** (`src/typing.js` `destructure`, `restSlots`): the slots the other items
  leave, collapsed.
- **`f(t)` spreads** (`src/validate.js` `spreadTupleArgs`, after the typer): a positional arg
  holding a tuple becomes its slot reads, each typed; its names join the named args, those written
  beside it winning. Decided once in the front end; no codegen decides it.
- **`...t` of a tuple refused** (`checkTypeDestructure`): `a, :k = ...t` and `a, :k = ...two()`.
  `f(...t)` errors as before.
- Targets, for the reads this makes reachable: erlang reads a tuple's slot by `element/2` of the
  whole (a rest param's captured parts restored beside it); rust reads one through `rustObjectOf`
  (a cell's by its tags), holds a rest or a merge as built in a lambda and a branch (`builtTuple`,
  one helper for the five copies of the rule), and holds a named arg's tuple whole.
- Tests rewritten to hold a tuple by `...t = …` (26 files); `values_describe_themselves` passes a
  tuple into an `Anything` slot as a named arg, since a positional one spreads;
  `tuple_parens`'s term-param case expects the signature mismatch the spread gives.
- New: `__tests__/front/core_types/tuple_held.test.js` (the refusals; `f(t)` lowered, a written
  name winning); `__tests__/core_types/tuple_spread.test.js` second describe (held from a call,
  written, one value; spread in a handler, a lambda, a guard and the tail, at file level).
- The note: decisions 4–6 and the readings below.
- Filed: `an-overload-forwards-a-named-arg-by-its-key` (Exterminate; on `main` too).

**A reading taken, for review:** a tuple as a *named* arg's value is one slot, held whole
(`f(x: (head: 1, tail: 2))`); only a positional one spreads. Decision 1 (a tuple in an `Anything`
slot goes tagged slot by slot) reaches it so.

### Probed

js, erlang, rust: a runtime test of each, on the branch. `main`: compiled with its front end.

| Shape | main | branch js | erlang | rust |
|---|---|---|---|---|
| `...t = two()`, `t[0]`, `t.k` in a handler | parse error | ✓ | ✓ | ✓ |
| `...t = two()` at file level, read in a handler | parse error | ✓ | ✓ (hung before the cell fix) | ✓ (named lost before) |
| `...w = (3, 4, k: "b")` at file level, `f(w)` | parse error | ✓ | ✓ | ✓ |
| `...one = 9`, file level and handler | parse error | ✓ | ✓ | ✓ (BigInt as a tuple before) |
| `...t` / `f(t)` in a class's function | parse error | ✓ | ✓ | ✓ |
| `f(t)` in a lambda | parse error | ✓ | ✓ | ✓ (`Value` vs `BvObject` before) |
| `f(t)` in a guard and the tail after it | parse error | ✓ | ✓ | ✓ |
| `...m = (...t, k: "m")`, `f(m)` | parse error | ✓ | ✓ | ✓ |
| `a, b, ...more = two()`, `g(a, more)` | refused (`g` gets 2) | ✓ | ✓ | ✓ |
| `f(t, k: "z")`: the written name wins | — | front test | | |
| `a = (1, k: "a")`, `p = (a: 1, b: "x")`, `s = 1, 2` at file level, a class's function, a lambda | compiles | refused | | |
| `a, :k = ...t` of a held tuple; `...two()` | compiles | refused | | |
| `f(...t)` | refused | refused | | |
| `t = two()` (several values) | refused ("needs a type") | the same | | |

| a rest param forwarded, `g = (...xs) -> f(xs)` | refused (1 positional) | the same: its binding is `'Tuple'`, no slots to spread (the split's) | | |

Not probed: a held tuple through a `repeat`/`for` body, a deferred reply (`...`) of `f(t)`.
