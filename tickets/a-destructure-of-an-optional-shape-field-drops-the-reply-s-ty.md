---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-destructure-of-an-optional-shape-field-drops-the-reply-s-ty
---
# Fix: a destructure of an optional shape field drops the reply's ty

Found rewriting tests off `Tuple` (`a-tuple-is-a-form-not-a-type`, `object_reply_named`).

Problem:

```brevity
@f = {
  o (Integer?, Integer, k: Integer?) = (null, 2, k: 3)
  _, p, :k = o
  return :p, :k        \ the reply goes out with no ty at all
}
```

Expect: the reply carries its `ty` with no types written.

Writing the items' types (`p Integer, :k Integer?`) gives the reply its `ty` today. A destructure
takes its items' types from the shape (src/call_types.js), but an optional (`T?`) entry seems to
leave the item untyped, and an untyped item drops the whole reply's tags. Check js, erlang and rust.

## Done (2026-12-30)

On `t/every-name-and-call-has-its-type-the-rest` (d186593f0), a test only: `main` 748ed2e87 types each
item of such a destructure by its entry, optional ones included, on every target.

The ticket's form is refused as it compiles: a name isn't typed by a tuple shape
(`o (Integer?, Integer, k: Integer?) = …`, src/parser_types.js `refuseShape`). The test
destructures a reply of that shape: `g = (n Integer) : (Integer?, Integer, k: Integer?) -> …`,
then `_, p, :k = g(n)`, replying `:p, :k` with no type written
(`__tests__/types/optional_destructure_reply.test.js`).

### Probed

On `main` 748ed2e87, no `src` change:

| Shape | js | erlang | rust | browser |
|---|---|---|---|---|
| `f(2)` | `re: { p: 2, k: 3 }, ty: { p: 'Integer', k: 'Integer' }` | the same | the same | the same |
| `f(0)` | `re: { p: 0, k: null }, ty: { p: 'Integer', k: 'null' }` | the same | the same | the same |
| the ticket's `o (…) = …` | refused: a name isn't typed by a tuple shape | the same | the same | the same |
