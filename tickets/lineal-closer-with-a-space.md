---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/71c7809083510aac17ee906dd954623692e4b9b4
---
# Lineal closer used  space instead of #: `end get`, `end @get`, `end #get`

Follows `lineal-rework`, which closes a `-->` body with `end` and the binding's name written
against it: `end#parse` for `parse`, `end#helper` for `#helper`, `end@get` or `end#@get` for
`@get`.

The closer reads as the binding does:

```
end get     \ protected
end @get    \ public
end #get    \ private
```

with optional parens: `end(get)`, `end(@get)`, `end(#get)`.

Decision: it replaces the `end#name` forms; Q: how `end` followed by a
name on the same line stays unambiguous with a statement (`end` is a keyword only there); and
what `end#label` for labelled constructs (`#label if …`) becomes. A: no bare `end`.

Decision: would replace old forms.

## Accepted (the user, 2026-12-07)

- `end` isn't required when the end of the file comes first: it closes every body still open (as
  built; `lineal_form.test.js`, "the end of the file closes every body still open").
  `notes/lineal-closer-2026-12-07.md` doesn't say so: add it when this lands.
- Land soon: it rewrites closers across 115 files, and any branch adding `end#x` or `end@x`
  breaks once it's in.
- When it lands, drop the mutation rule `fix-a-call-s-list-of-records-in-a-tuple-field-replies-null`
  and `fix-an-instance-s-cell-read-through-a-reference-gives-null` carry in
  `__tests__/syntax/mutation.test.js` ("a closer `end@x` is also written `end#@x`"): neither form
  is a closer now.
- It touches `kanban/speculative/`: land with `--test "npm run test && npm run test:board"`.
