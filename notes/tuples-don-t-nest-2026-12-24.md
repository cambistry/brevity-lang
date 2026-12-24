# Tuples don't nest (2026-12-24)

The user, 2026-12-24, in review of `the-lowered-tree-carries-each-slot-s-wire-tag`. For now.
Supersedes, in `tuple-is-no-type-2026-12-23.md`: "A named arg's value is one slot, and a tuple there
is held whole: `f(x: (head: 1, tail: 2))`"; in its "Decided", "A slot can hold a tuple without
spreading it, positional or named" (`f(x: (head: 1, tail: 2))`, `f(x: (1, 2))`, `((1, 2), (3, 4))`),
and "`f(t1, t2)` passes two args, each a tuple". Stands with `a-tuple-is-destructured-only-2026-12-24.md`.

## Why

A reply goes out as its positional values, then its named part as one trailing object. A tuple of
named slots is an object too, so standing last it reads as the named part: `return 1, (a: 3)` and
`return 1, a: 3` are the same message (`re: [1, {a: 3}], ty: ['Integer', {a: 'Integer'}]`). Telling
them apart would take a `ty` the wire doesn't allow (`[{a: 'Integer'}]`, against the collapse rule,
`wire-op-args-bracketed-re-collapsed-2026-12-11.md`). Parentheses group operations; for values they
carry no meaning.

## Decision

- **A tuple's slot holds one value, never a tuple.** A tuple as any slot's value, positional or
  named, is a compile error:

  ```brevity
  return (a: 3), 1            \ refused
  return 1, (a: 3)            \ refused
  return [1, 2], (a: 3)       \ refused: the whole reply is the tuple
  return v: (a: 1, b: "x")    \ refused
  f(x: (head: 1, tail: 2))    \ refused
  ...t = two()
  return v: t                 \ refused: t holds a tuple
  ```

- **Only a tuple of one positional slot unpacks to its value:** `(x)` is `x`. `((1), a: (3))` is
  `(1, a: 3)`; `((1, 2))` is `(1, 2)`.
- **What stays:** a tuple as a whole reply or a call's whole args (`return a: 1, b: "x"`, `f(t)`);
  spreading in structuring (`return ...t, z: 3`); a destructure, its rest included; an overload's
  tuple of functions (`h = (&f, &g)`); a term's value in a slot (`v: Point(x: 1)`), a term being no
  tuple.

  ```brevity
  return [1, 2], a: 3   \ re: [[1, 2], {a: 3}], ty: [['%t', 'List', ['Integer', 'Integer']], {a: 'Integer'}]
  ```

## Open

- Whether tuples nest later, and how a nested one would go out.
