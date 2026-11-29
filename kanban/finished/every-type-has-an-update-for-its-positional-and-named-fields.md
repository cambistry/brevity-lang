---
created: 2026-11-29
---
# Every type should have an `update`, for its positional fields and its named ones

From the user, 2026-11-29. Follows `a-type-s-update-entry-gives-its-cells-the-update-operator`,
which gave a type's declared `update` the operator and a free one to a type of named fields
only (its decisions 2 and 3; this ticket replaces them).

```brevity
v <| value             // the first positional field replaced
v <| arg1, arg2        // the first two
v <| _, arg2           // the second; the first kept
v <| pos, key: named   // mixed: a positional field and a named one
```

Want:
- **Every type has an `update`,** a pure function of the type (`notes/type-namespaces-settled-2026-11-27.md`),
  so `T.update(v, …)` gives a new value, `v.update!(…)` writes a cell through it (the automatic
  `!`), and `v <| …` is the operator's spelling of the same. The same args work in all three.
- **Its args are the fields to replace:** positional ones by place, named ones by name; `_` in a
  positional place keeps that field. The fields not given are kept.
- **Parens around the args are allowed and optional** (the user, 2026-11-29):
  `v <| (pos, key: named)` is `v <| pos, key: named`. The parenthesized form is the input
  Object written whole; check what `t <| (status: "done")` parses to today (likely one
  positional value, an Object) and make the two the same.
- **A declared `update` replaces the free one** (as today).
- Through a chain and on a `File[C]`, as `<|` is today.
- Every target.

## Decisions (2026-11-29)

1. **`_` means "keep this field" in an `update`'s args only** (`T.update`, `.update!`, `<|`);
   anywhere else in a call's args it is an error.
2. **More positional args than the type has fields, or a name it doesn't have, is a compile
   error.**
3. **A one-field type's `<|` replaces its one field:** `ls <| "x"` is the same write as
   `ls <- Lines("x")`.
4. Whether a declared `update` may also take the free one's args: no, it replaces it. The rest
   stays with `review-a-type-s-update-shapes`.
5. **`<|` is not `<-` with one value** (the user, 2026-11-29: "at least that's my current
   viewpoint"). A cell of a built-in scalar or a List has no `update`, so `x *Integer = 0;
   x <| 1` is a compile error; `x <- 1` writes it. Today `<|` on such a cell replaces, as `<-`
   does, in `__tests__/operators/own_published_cell.test.js` (`@a <| 7`),
   `__tests__/classes/class_scope.test.js` (`@Nested.pub <| 9`) and
   `__tests__/classes/class_qualified.test.js` (`class::prot <| 7`); those become tests that it
   is an error. An actor's declared `update` (`a <| name: "x"`) stays.
6. **`_` is for the free `update` only:** in a call to a declared `update` (its params are its
   author's) it is an error.
7. **A free update that replaces every field is a whole write:** nothing read is used, so it
   lowers as `<-` does. On a `File[C]` that is one unconditional `$set`, with no read and no
   version check (`columns <| "x"` on `File[Lines]` is `columns <- Lines("x")` on the wire); a
   partial one reads, updates and writes on the version read. "The wire should optimize."

## Done (2026-11-29)

- Parser: `_` is a `KeepArg` in an expression; parenthesized args that end a `<|` statement are
  read as the bare ones.
- `src/type_namespaces.js`: a free update is a function of the type made for its call
  (`T__update<n>(v, a0, …)`: the value destructured, the fields given replaced), so `<|`,
  `T.update(v, …)` and `.update!(…)` (at any depth; `t.a.update!(…)` is `t.a <| …`) are all the
  same call. A declared `update` refuses `_`; `_` left anywhere else is an error
  (`refuseKeptArgs`). `<|` on a cell of a built-in scalar or a List, the class's cells through
  `class` and `@C` included, is an error. On a `File[C]`, an update replacing every field is one
  `$set`, nothing read.
- Tests: `__tests__/types/type_update.test.js` (a free update, compile errors),
  `__tests__/services/file_update.fs.test.js`; the scalar `<|` cases in
  `operators/own_published_cell`, `classes/class_scope` and `classes/class_qualified` are
  compile-error tests, their scripts writing those cells with `<-`.
