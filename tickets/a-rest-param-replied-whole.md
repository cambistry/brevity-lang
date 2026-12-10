---
created: 2026-12-09
---
# A rest param replied whole

Follow-up of `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target` (2026-12-09, its
post-merge review). Broken there before it, too.

```
@whole = (...xs) -> { return xs }
```

sent `[[5, 'x'], 'whole']`, on `main` (0488280b), the same with `...args`:
- js: replies the runtime's own object, `[{ positional: [...], named: {}, positional_types: null,
  named_types: null }]`.
- erlang: doesn't build, `Xs` unbound (a rest param is held as `{Xs_pos, Xs_named}`).
- rust: replies empty arrays.

`return ...xs` (the spread, `core_types/structure.test.js`) forwards the args and works.

Open: what `return xs` replies. The args forwarded as its own values (`re: [5, 'x']`), as the
spread does and as a call's reply passes on (notes/every-name-is-typed-2026-12-08.md); or one Tuple
value. notes/tuple-is-a-form-2026-12-07.md says a rest param is the one open shape, and doesn't say.
