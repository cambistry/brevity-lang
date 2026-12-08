---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-untyped-local-of-a-type-reads-its-entry-as-a-tuple-part
---
# An untyped local of a declared type reads `x[k]` as a tuple part

Found working `a-type-s-block-is-a-singleton`. On `main` (with `[k K]`, the entry's form there).

```brevity
type T(n: Integer) {
  @[k Integer] = (t T) -> t.n + k
}
@r5 = { t = T(n: 1); return t[5] }
```

js compiles `t[5]` to `t__1.positional[5]`, a tuple's part, so `r5` fails at run time. Typed,
`t T = T(n: 1)`, it calls the type's entry and replies 6. The untyped local is a `T` by its
construction, so its entry is the type's; a read the compiler can't settle is a compile error,
never a tuple part taken silently.
