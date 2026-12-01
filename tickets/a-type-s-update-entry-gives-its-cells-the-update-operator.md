---
created: 2026-11-29
---
# A type's `update` entry should give its cells the update operator

From the user, 2026-11-29.

```brevity
type T(Text) {
  update = (t T, …update_args) { … |> T }
}

t = *T("…")
t <| (update_params)
```

Want: an entry named `update` in a type's block, taking the value first and giving a `T` back,
is what the update operator, `<|`, does on a cell of the type: `t <| args` is
`t <- T.update(t, args)`,
as `x.name <- p` is the put of a `set` (`notes/type-views-get-and-put-2026-11-28.md`). Natively
supported: nothing else declared.

`t = *T("…")` is the existing form of a cell made from a construction
(`__tests__/types/type_actorization.test.js`, `coords = *Point(0, 0)`).

## Decisions (2026-11-29)

1. **What follows `<|` is the entry's params after the value, written as a call's args,** as
   an actor's `update` takes them (`a <| name: "x"`, `s <| 42, label: "x"`;
   `__tests__/operators/update.test.js`) and as `<-` takes a put's: `t <| status: "done"`.
2. **`<|` on a cell of a type with no `update` is a compile error,** as on an actor without
   one and as `<-` without a `set`. (A scalar cell's `<|`, a replace, stays as it is.)
3. **A type of named fields has a free `update`:** the fields given are replaced, the rest kept
   (`tk <| status: "done", n: 2`), the merge `<!` was meant for. A declared `update` takes its
   place.
4. **Through a chain:** `t.view <| args` updates the last part through its type's `update`
   (declared or free), then puts back up the chain as `<-` does
   (`notes/type-view-chains-2026-11-29.md`); the refusal of `<|` on a chain goes.
5. **On a `File[C]`:** `columns <| args` is a versioned read, update, write, as a view write is.
6. **`t <| args` is the operator's spelling of `t.update!(args)`,** the automatic `!` of an
   entry that takes and gives the type. Both write the same.
7. **One `update` per type** for now. Several (overloads, other shapes) are
   `review-a-type-s-update-shapes`.

The operator is the existing `<|` (`UPDATE`, `src/lexer.js`). Every target.

## Done (2026-11-29)

- Parser: `update = …` in a type's block is an entry named `update`; `t.update!(…)` parses (a
  member named by a keyword).
- `src/type_namespaces.js`: `<|` on a cell of a type (one value, or several as a call's args)
  calls its `update`, checked to take the value first and give the type back, its args fitted;
  or, with none, the free field merge of a type of named fields; else an error. Through a
  chain (`t.a.b <| …`, `t.view <| …`) the last part is updated and put back; the one-link form
  used to drop the `<|` and write as `<-`. On a `File[C]`, `columns <| …` reads, updates, and
  writes on the version read.
- Rust reads a field off a cell's state as a Value.
- Tests: `__tests__/types/type_update.test.js`; `<|` on a File in
  `__tests__/services/file_views.fs.test.js`; `view_chains.test.js`'s refusal of `<|` on a
  chain is now its error for a part of no declared type.
