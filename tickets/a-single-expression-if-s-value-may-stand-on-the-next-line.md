---
created: 2026-12-31
---
# A single-expression `if`'s value may stand on the line after its condition, indented

Found writing the web board's ticket page (site/board/t.bv `valueOf`). Builds on notes/single-expression-if-2026-12-06.md.

Today: the value of `if (c) a else b` is read only from the condition's line. `else` may start the next line (`if (c) a` / `else b` compiles), but a value written on its own line after `if (c)` or `else` ends the `if`: `Unexpected token in expression: KEYWORD 'else'`, or `NEWLINE` in an expression body.

```brevity
valueOf = (key Text, v Text) -> {
  if (key == "branch")
    <span><a href="#{repoUrl}/compare/main...#{v}">#{v}</a></span>
  else if (Text.starts_with(v, "#{repoUrl}/"))
    <span><a href="#{v}">#{Text.after(v, "#{repoUrl}/")}</a></span>
  else
    <span>#{v}</span>
}
```

Expect: this compiles, each value the indented line after its condition or its `else`, in a braced body and as an expression body (`f = (k Text) ->` then the `if` on the next lines). It means what the one-line `if (c) a else if (d) b else e` means, on every target, with a front test of the parse. A value on the next line that isn't indented past its `if` is still an error.
