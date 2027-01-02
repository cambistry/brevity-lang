---
created: 2026-12-30
branch: t/fix-markup-s-interpolation-of-a-call-replying-several-values-or-none-shows-object-object
---
# Fix: markup's `#{…}` of a call replying several values or none shows `[object Object]`

Found reviewing `in-the-page-a-call-isn-t-its-value` (2026-12-30); `main` 45ea535e2 has it.

Problem: in a page, a call in markup's `#{…}` replying several values, a named tuple or none shows
`[object Object]`, with no error. A Text's `#{…}` refuses the same call as it compiles.

```brevity
t = () -> (1, 2)
n = (k Text) -> { return k, z: 1 }
e = () -> ()
body.append!(<p>#{t()}</p>)      \ [object Object]
body.append!(<p>#{n("a")}</p>)   \ [object Object]
body.append!(<p>#{e()}</p>)      \ [object Object]
@x = () -> "#{t()}"              \ refused: "'t()' replies 2 values, and this takes one value"
```

`oneValueOf` (src/as_check.js) lets a tuple's type through, its `asDescriptor` being null.

## Expect

Markup's `#{…}` refuses a call of other than one value as a Text's does, in the front end.

Tests: a `front` test of each refusal.

## Done

Commit bf58d2628 on `t/fix-markup-s-interpolation-of-a-call-replying-several-values-or-none-shows-object-object`.

- **Fix:** the one-value places (src/validate.js, beside `InterpolatedString`) take markup's `#{…}`, a `strinterp` child, so it gets a Text's refusals word for word. This is in the front end, the one place for all targets.
- **Tests:** `front/html/markup_interpolation.front.test.js`: several values, a named value and none, each refused.

### Probed

| Case | compile (front end) |
|---|---|
| `<p>#{t()}</p>`, `t = () -> (1, 2)` | "'t()' replies 2 values, and this takes one value" |
| `<p>#{n("a")}</p>`, replying `k, z: 1` | "'n()' replies Text, z: Integer, and this takes one value" |
| `<p>#{e()}</p>`, `e = () -> ()` | "'e()' replies 0 values, and this takes one value" |
| `<p>#{o()}</p>`, one value | compiles |
| `<p>{ t() }</p>`, `{ e() }` (not the ticket's) | already refused: "a value that isn't one goes in as text" |
| in a page, on main | not probed: the ticket's `[object Object]` |
| tests: front; js; dom | 6051; 5136; 792 passed, shuffled |
