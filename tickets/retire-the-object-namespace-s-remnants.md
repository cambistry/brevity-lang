---
created: 2026-12-16
---
# Retire the `Object` namespace's remnants

Expect: (the user, 2026-12-16) retire `Object.get`, `Object.put`, `Object.has` and the rest, and
review anything still living in the `Object` namespace. `Object` is no type
(`tuple-is-a-form-2026-12-07.md`: "There is no type called `Tuple` (nor `Object`)"); a tuple's
values come out by destructure, or, while it stands, a field read (`o.a`, under
`reconsider-the-dot-accessor-into-tuples-and-terms`); keys computed at runtime are a Map's or a
declared type's.

## Found on `main` (2026-12-16)

Today: the functions look gone already: `__tests__/core_types/object_has.test.js` asserts
`Tuple.has(o, k)` is "'Tuple' is not defined", `object_put_get.test.js` reads by destructure and
keeps keyed state in a `term` or a `List[Pair]`, and no Brevity source in `src`, `__tests__`,
`kanban/bv` or the docs calls `Object.get`, `put` or `has`. So this is an audit and a tidy:

- **The note.** `notes/object-model-2026-12-02.md` still states the computed-key functions
  ("Computed keys are allowed. `Object.put(o, k, v)` and `Object.get(o, k)` … `Object.has(o, k)`
  stays"), an open `Object` held as sorted pairs, `obj.put!(k, v)` on a cell, and "a read of an
  absent field (`o.a`) is `null`". Nothing marks those superseded. A dated note should say what
  of it stands.
- **The compiler and runtimes:** any path still taking `Object` as a name (a type, a namespace, a
  cell type `*Object`), and the open-shape "sorted pairs" representation, if anything still builds
  one. Each such path should refuse as an ordinary unknown name (memory/compiler.md: no detectors).
- **Names.** 408 uses of `BvObject` / `bv_object_*` in `src` are structural (memory/compiler.md:
  AST and runtime names aren't renamed to the user's vocabulary); the test files named
  `object_*` (`object_has`, `object_put_get`, `object_names`, `object_arg_wire`,
  `object_reply_built`, `object_reply_named`) test tuples: renaming them is the user's call.
- **Errors and docs:** none found saying `Object` on `main`; checked again at the end.

## Work

- Grep and probe each path above; remove what takes `Object` as a Brevity name.
- The note: a dated one superseding `object-model-2026-12-02.md`'s computed keys, open Object and
  absent-is-null; the old one points to it.
- Tests: `Object.get(o, k)`, `Object.put(o, k, v)`, `Object.has(o, k)`, `x *Object` each a compile
  error as an unknown name, one source per case.
