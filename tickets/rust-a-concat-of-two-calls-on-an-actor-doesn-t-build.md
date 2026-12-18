---
created: 2026-12-18
---
# Rust: a concat of two calls on an actor doesn't build

Follow-up of `rust-a-concat-of-a-call-on-an-actor-is-quoted`, from its review (2026-12-18). On
`main` (2bfac507) and that branch alike.

```brevity
@Box = *{ @who = { return "public" } }
@both = {
  b = @Box()
  t Text = b.who() + b.who()
  return t
}
```

Js and erlang reply `publicpublic`. Rust doesn't build: `E0308`, `&str` expected, found `String`.
The concat isn't a `format!`: each call is taken as Text (`bv_as(…, "Text").as_str().unwrap_or("").to_string()`)
and the two `String`s are added.

## Want

- A Text `+` of two calls on an actor replies their concat on every target: on a local, an `Actor`
  param and a class's param, in a lambda.
- A runtime test, every target, beside "a call on each as an operand of a concat"
  (`__tests__/classes/instance_lists.test.js`).
