---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/ca950aefdc6947fd07a2caac0d19e56a6bb5ead5
---
# Fix: an Object cell or param destructures on erlang and rust

Blocks `a-destructure-at-file-level-binds-cells`. Fine on js; on erlang and rust a destructure
of an Object held in a cell, or given as a param, fails:

```brevity
f = (k Integer) -> { return k, n: k + 1 }
held Object = f(1)
g = (o Object) -> {
  a Integer, n: Integer = o
  return a + n
}
@direct = {
  a Integer, n: Integer = held
  return a + n
}
@viaParam = {
  m Object = f(1)
  v Integer = g(m)
  return v
}
```

- `@direct`, erlang: doesn't compile, `variable 'Held' is unbound` (the cell read as a local).
  rust: fails too.
- `@viaParam`, rust: the param holds the Object's wire form (a `Value`), and the destructure
  read it as a `BvObject`, which didn't compile. On t/a-destructure-at-file-level-binds-cells
  the destructure takes either (`BvObjectLike::bv_object`, statements.js), and it then fails
  at run time: `bv_as:'n': no field n to destructure`. The named field is lost between the
  Object's wire form as an arg and `BvObject::pack` of it.

Want: both destructure on js, erlang and rust, as a local Object does.

## Rejected 2026-12-06

The erlang half is right. The rust half reads an `Object` param, held as its bare wire values,
by the destructure's pattern: when the pattern names a field, the last value is taken for the
named part (`BvObject::shaped`, `BvObjectLike::bv_object_shaped`). That is a receiver guessing a
value's layout from what it expects, which the user ruled out on 2026-12-02
(`an-object-is-unpacked-by-its-shape-or-ty`, "no fallback reading … never unpacked by a guess").
The same Object reads differently under different patterns: one whose last positional value is
itself an Object, destructured with a named field, would have that nested Object read as its own
named part (not run; add it as a test).

Fix on this branch: rust keeps an `Object` param as an Object (a `BvObject`, or its values with
their `ty`), never as bare wire values, so a destructure reads it as it reads a local Object, with
no guess. Remove `shaped`. Tests: the existing three, plus the nested-Object case above and an
Object with no named part destructured with one (fails "no field").

`a-destructure-at-file-level-binds-cells` and
`test-destructuring-a-type-value-by-spread-positional-named-and-mixed` are stacked on this branch:
rebase them onto the fix and ready them again.

Answered by ca950aef (an-object-cell-or-param-destructures-on-erlang-and-rust).
