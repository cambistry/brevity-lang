---
created: 2026-12-04
---
# A dot read of a type's function on any expression is refused, as on a name

```brevity
type Doc(Text) {
  body = (d Doc) -> { Text.upper(d as Text) }
}
@viaDot = {
  d Doc | null = Doc("ab")
  b Text = (d ?? Doc("")).body
  return b
}
```

`d.body` on a name is refused at compile time ("'body' is a function of 'Doc', reached
through the type: write 'Doc.body(d)'", src/type_namespaces.js). On any other expression,
here a parenthesized `??`, it compiles, and the read gives null: `viaDot` fails with "as Text:
got null". Found in the bv board's tickets model. The check looks only at an `Identifier`
object; it should hold for every expression of the type.
