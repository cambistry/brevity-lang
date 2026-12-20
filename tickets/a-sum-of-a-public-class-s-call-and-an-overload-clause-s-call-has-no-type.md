---
created: 2026-12-19
---
# A sum of a public class's call and an overload clause's call has no type

Found 2026-12-19 probing `a-constructor-is-a-function-returning-an-actor`; `main` (bc61bdc3) has it
in the old spelling too, on every target ("No type for this BinaryExpr").

```brevity
@P = (n Integer) -> {
  twice = n * 2
  *{ @get = { twice } }
}
C = (n Integer) -> *{ @get = { n } }
C << (t Text) -> {
  len = Text.size(t)
  *{ @get = { len } }
}
@go = { @P(2).get() + C("abcd").get() }
```

Each call alone types (`@go = { @P(2).get() }`, `@go = { C("abcd").get() + 1 }`), and so does the
sum when neither constructor binds a local (`@P = (n Integer) -> *{ @get = { n } }`, the clause
`C << (t Text) -> *{ @get = { 4 } }`). The sum's operands are both `Integer`: `@go` replies 8.

Test (js, erlang, rust, browser): the script above, `@go` replying 8.
