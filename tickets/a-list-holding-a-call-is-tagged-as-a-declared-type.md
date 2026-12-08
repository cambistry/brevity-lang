---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-list-holding-a-call-is-tagged-as-a-declared-type
---
# A List holding a call goes out tagged as a type the file declares

Found working `a-type-s-block-is-a-singleton`. On `main`, js, erlang and rust alike.

A List literal with a call in it isn't typed at compile time, so its reply is tagged from its
values at run time (`_bvTyOf` on js). With a type declared in the file, a List of Integers is
tagged as that type:

```brevity
type T(n: Integer)
f = () -> 10
@c = { return [f(), 3] }
```

`c` replies `re: [[10, 3]]`, `ty: [":T"]`; expected `[["%t", "List", ["Integer"]]]`. Two
things to settle: the runtime tag of a List of Integers must never be a declared type, and the
literal could be typed at compile time, as `f()` is Integer.
