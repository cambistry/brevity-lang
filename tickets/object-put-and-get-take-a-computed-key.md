---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/751146f477393be80a52e401f678c5d7dccd99e4
---
# `Object.put` and `Object.get` should take a computed key

Third of the Object model's tickets (`notes/object-model-2026-12-02.md`).

Today: `Object.has(o, k)` is Object's only function (`src/text_methods.js:38`). A field is read as
`o.a`; `o[k]` with a runtime `k` is a compile error ("Object has no '[]'").

Want:

    obj *Object = Object(key: "val")
    append! = (k Text, v Text) { obj <- obj.put(k, v) }

- `Object.put(o, k, v)` gives a new Object with field `k` set; `Object.get(o, k)` reads it,
  `null` if absent. `k` is Text, computed at runtime.
- On a cell, `obj.put!(k, v)` is `obj <- Object.put(obj, k, v)`, by the cell rule of
  `type-namespaces-settled-2026-11-27.md`.
- Static types: a `put` with a literal name keeps the shape known (the same shape, or the shape
  plus that name); a computed name gives an open `Object`. `get` gives `Anything`, or the field's
  type when the name is a literal in a known shape.

On all three targets. Until `known-object-shapes-compile-to-slots` lands, every Object is a
container, so this is the API and its types; the representation follows there.

Done when: put, get and the cell form are tested on js, erlang and rust, with the static types,
and the full suite is green.
