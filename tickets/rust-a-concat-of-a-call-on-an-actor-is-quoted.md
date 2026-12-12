---
created: 2026-12-09
---
# Rust: a concat of a call on an actor is quoted

Follow-up of `a-lambda-over-a-list-of-actors-replies-wrong`, from its review.

```brevity
@Box = *{ @who = { return "public" } }
@lambdaActor = {
  xs List[Text] = List.map([@Box()], (b Actor) -> b.who() + "!")
  return xs
}
bodyActor = (b Actor) -> {
  t Text = b.who() + "!"
  return t
}
bodyClass = (b @Box) -> {
  t Text = b.who() + "!"
  return t
}
@inBodyActor = { return bodyActor(@Box()) }
@inBodyClass = { return bodyClass(@Box()) }
```

Js replies `public!` for each (`[['public!']]` for the map). Rust:

| | `main` (94caf540) | that ticket's branch, merged onto it |
|---|---|---|
| each of the three | `["public"]!` | `"public"!` |

The call's reply reaches the concat as a `Value`, written as JSON: the packed reply on `main`, its
one value on the branch. The same lambda with `b @Box` replies `public!` on both. Erlang replied
`public!` for the lambda form with `b Actor`; the two body forms weren't run there.

Want: a call on an actor as a `+` operand of Text is its reply's one value as Text, whatever the
receiver's type and wherever the call is written. Tests: the three above, every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a map's concat of a call on an actor`
- `a concat of a call on an Actor param`
- `a concat of a call on a class's param`
