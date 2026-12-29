---
created: 2026-12-28
---
# Fix: `as` is refused in a cell's dot-call args

Found writing the polling board (2026-12-28).

Problem: `as` is read in a call's args everywhere but a cell's dot call, on `main` alike:

```brevity
xs *List[Text] = []
@go! = (v Text | null) -> {
  xs.append!(v as Text)        \ today: Expected RPAREN, got KEYWORD 'as'
  return xs
}
```

`Text.size(v as Text)`, `f(v as Text)` and `m[v as Text]` compile. Binding it first works
(`k Text = v as Text`, `xs.append!(k)`).

Expect: a cell's dot call reads its args as any call's are, with a test of `c.put!(k, v as Text)`
and `xs.append!(v as Text)`.

## Closed (2026-12-29)

Merged into `a-form-is-refused-in-one-place-and-taken-in-another`.
