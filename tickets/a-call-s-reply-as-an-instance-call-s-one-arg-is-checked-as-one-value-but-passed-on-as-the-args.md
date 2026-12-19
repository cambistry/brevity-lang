---
created: 2026-12-19
---
# A call's reply as an instance call's one arg is checked as one value, but passed on as the args

Found working `an-instance-call-s-named-arg-to-an-anything-param-loses-what-it-is` (2026-12-19), on
`main` (bc61bdc3).

```brevity
Box2 = *{
  n *Anything = 0
  @keep! = (x Anything) -> { n <- x }
  @keepN! = (x: Anything) -> { n <- x }
  @get = { return n }
}
mk = () -> (a: 1, b: "x")
mx = () -> (x: 5)
@forwarded = {
  b = Box2()
  b.keep!(mk())
  return b.get()
}
@fits = {
  b = Box2()
  b.keepN!(mx())
  return b.get()
}
```

- The arg check counts `mk()` as one positional: `forwarded` compiles (one positional for `x`), and
  `fits` is refused ("'Box2.keepN!()' call doesn't match any signature: (x: Anything). Got 1
  positional").
- js and erlang pass the reply on as the call's args: `forwarded` gives `keep!` `a:` and `b:`, no
  `x`, and replies `ex: "'a': the destructure got 0 values for 1"`.
- Rust holds the call as one value: `forwarded` replies `{ a: 1, b: 'x' }`.

A reply is a tuple as a call's args are (notes/every-name-is-typed-2026-12-08.md): a call standing
as the one arg passes its tuple on.

## Want

- The check reads a call's reply alone in the parens as the args it is: `fits` compiles and
  replies `5`; `forwarded` is refused at compile time (`keep!` takes `x`, given `a:` and `b:`).
- Rust passes it on as js and erlang do. Runtime tests, every target.
