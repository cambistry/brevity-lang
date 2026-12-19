---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-concat-of-two-calls-on-an-actor-doesn-t-build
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

## Done

Rust's `+` takes the Text branch (`format!`) when an operand is Text, by `exprTypeOf`
(src/codegen/rust/expressions.js), which knew literals, names and nested `+` only. It now reads any
other operand's type from the typed tree (`e.ty`), so a call on an actor is Text as its reply is.

Test: `__tests__/classes/instance_lists.test.js`, "a concat of two calls on one: on a local, an
Actor param and a class's, in a lambda and a map", every target.

### Probed

Rust output, `main` (a87d98fb) beside the branch; js and erlang codegen unchanged.

| Shape | `main` rust | branch rust |
|---|---|---|
| `b.who() + b.who()` on a local, an `Actor` param, a class's param, in a lambda | `String + String`: E0308 (the ticket) | `format!`, replies `publicpublic` (test) |
| the same in a `List.map` lambda | `String + String` | `format!`, replies `publicpublic` (test) |
| `"<" + b.who()`, `p + b.who()` (Text local) | `format!` | unchanged |
| `b.n() + b.n()`, Integer | numeric add | unchanged |
| `b.bytes() + b.bytes()`, `@bytes = { return "ab" as Blob }` | `String + String`, doesn't build | `format!` into a `BvBlob` |

The last row isn't a form: a Blob `+` is refused when the reply is bound as a Blob first. It passes
only because the call is typed Text, a typing bug on `main` too. Filed:
`a-function-replying-a-value-as-blob-is-typed-text` (Exterminate).
