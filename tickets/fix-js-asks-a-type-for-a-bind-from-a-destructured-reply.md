---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/ff74f570ecec212322d378fdec661f4994be92e3
---
# Fix: js asks a type for a bind of a destructured reply's values

Found landing `a-loop-is-written-in-an-if-s-block`. On js, a bind of arithmetic on the names a
destructure of an own call gives is refused:

```brevity
@parts = (n Integer) -->
  a, :d = pair(n)
  r = a + d
  return :r
end@parts

pair = (n Integer) -->
  return n, d: 2
end#pair
```

"Variable 'r' requires a type annotation — use 'r Type = ...'"
(`src/codegen/javascript/statements.js`). Erlang runs it, replying `(r: 6)`; rust compiles it
(see `fix-rust-replies-an-untyped-local-s-name-for-its-value`).

`pair`'s reply shape is known (`replyShape`, `src/call_types.js`), so `a` and `d` could take its
types (Integer). Either they do, or `r` takes the type its value has, as an untyped bind does
(`typeUntypedBinds`, `notes/untyped-binds-take-their-value-s-type-2026-12-02.md`). Want: it
compiles and runs on every target, with a test.
