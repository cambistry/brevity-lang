---
created: 2026-12-07
---
# An untyped bind of anything is tagged on the wire only on rust

Found on `a-bind-of-a-value-nothing-types-is-a-compile-error`. A reply of a name written
`Anything` is tagged by what it holds, on every target. One bound with no type to a value of
anything is tagged on rust alone:

```brevity
plain = Text.split("a b", " ")
@typed = (i Integer) -> {
  r Anything = if (i >= 0) List.at(plain, i) ?? "?" else "?"
  return :r                \ ty: [{ r: 'Text' }] on js, erlang, rust
}
@untyped = (i Integer) -> {
  r = if (i >= 0) List.at(plain, i) ?? "?" else "?"
  return :r                \ ty: [{ r: 'Text' }] on rust; none on js, erlang
}
```

A bind kept untyped because its value is anything is an `Anything`
(notes/untyped-binds-take-their-value-s-type-2026-12-02.md), so it should go out as `r Anything`
does: tagged on every target.
