---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-an-untyped-bind-of-an-anything-param-sends-it-as
---
# Erlang: an untyped bind of an Anything param sends it `$as`

Found by `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-09), which builds and runs each reply shape on every target and waits on this. On `main` 0488280b.

```brevity
@f = (an Anything) -> {
  v = an
  return v
}
@r = { return @f(1) }
```

Js replies `1`. Erlang sends `{ op: ['Anything', '$as'], to: 1 }`, as if `v = an` were an
`as` on an actor, and never replies; the same from a private function and a class's. Typed
(`v Anything = an`) it does the same. Bare (`return an`) it's right. A test on every target.

## Done

On `t/erlang-an-untyped-bind-of-an-anything-param-sends-it-as`.

- Why: a name of `Anything` (and an untyped one) may hold an actor, so codegen keeps it among the
  body's instance names (`localInstanceVars`), and a typed bind of one (`v = an` is typed
  `Anything`) was an `as` to it. Erlang sent `$as` to the value whatever it was; rust asked any
  string (`is_string()`), and always for `Anything`.
- Erlang (`genErlMaybeAsSend`, src/codegen/erlang/statements.js): an actor, its process or its
  address (`#<…>`), is asked as before; any other value is bound as it is. Rust
  (`handleTypedAssign_LocalInstanceVar`): an address (`#<…>`) is asked, a Text value is checked
  as any value is (`bv_as`). Both: a bind to `Anything` is the value, whatever it is.
- Tests on every target, `functions/reply_untyped_names.test.js` ("a bind of a param of
  anything"): untyped, typed `Anything`, narrowed to its type, a Text value, in a private function
  and a class's function, an actor bound and replied.
- Filed (To Do): `erlang-a-call-on-an-actor-replied-through-anything-goes-to-null` (a call on the
  actor such a function replies, erlang, on `main` too), and
  `narrowing-anything-to-a-type-its-value-isn-t` (js and erlang bind `1` as Text, rust refuses).

### Probed

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| untyped, typed `Anything`, narrowed, a Text value (a handler) | erlang, rust | sends `$as` to the value, no reply | replies the value |
| a private function, a class's function, an actor | erlang, rust | sends `$as` to the value, no reply | replies the value (the actor's address) |
| all of the above | js, browser | replies the value | the same |
| a call on the actor replied through anything (`w = @bare(b); w.get()`) | erlang | to `null` | the same (filed) |
| narrowed to a type the value isn't (`v Text = an`, given `1`) | js, erlang / rust | `1` tagged Text / an `ex` | the same (filed) |

Not probed: a bind of an untyped param (no type written) of a lambda, which takes the same path.
