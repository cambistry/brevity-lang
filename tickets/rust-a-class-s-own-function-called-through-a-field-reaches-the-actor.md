---
created: 2026-12-14
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-class-s-own-function-called-through-a-field-reaches-the-actor
---
# Rust: a class's own function called through a field reaches the actor

Found probing `typed-tree-bindings-and-one-typing-pass`. On `main` 3063d3a5 too.

```brevity
term S(Integer, g: () -> (Integer))
K = *{
  named = { return 7 }
  @f_shape = {
    s = S(0, g: &named)
    v Integer = s.g()
    return v
  }
}
k = K()
@r = { return k.f_shape() }
```

`r` should reply 7; on rust it raises `error`. js and erlang reply 7. The field holds
`#<:~named>`, and `s.g()` calls it with `self.self_send`, which looks the selector up in the
actor's own `handle_op`, not the class's `child_k_dispatch`, so `~named` isn't found
(src/codegen/rust/expressions.js, the reference-field send; `self_send_msg` resolves only lambda
arms per class). The same function as the actor's own (`named` at file level) replies 7.

Want: a selector a class's function holds reaches that class's dispatch, as its lambdas' arms do.
A test on every target.

## Reply-shape rows

`a destructured slot of a function field's call`, in the `class` place (bare, named, whole,
bound, typed): they compile once `typed-tree-bindings-and-one-typing-pass` types the slot, and
raise on rust.

## Done

- Rust: a call through a field holding an address of ours (`#<:~named>`, `#<:f_shape:@0>`) sent it
  with `self.self_send`, the file actor's dispatch, wherever it was. In a class it's the class's
  own function or lambda, as a function value's call is (`callFnCode`): `selfAddrCall`
  (src/codegen/rust/expressions.js), at the three places a field's held address is called (a
  callback's reply, a silent one, a bind of one: src/codegen/rust/statements.js).
- Test: `__tests__/classes/class_function_in_field.test.js`, every target: the class's own
  function in a term's field; a named slot of its reply destructured (`:n = s.g()`, the matrix
  row); a lambda in the field; a function of one arg.

### Probed

js, erlang and rust, `main` (2bfac507) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| a class's `named` in `S(0, g: &named)`, `s.g()` | js, erlang `7`; rust `ex: error` | `7`, all three |
| `:n = s.g()`, g a class's function replying `n:` | js, erlang `8`; rust (the same script, not reached) | `8`, all three |
| a lambda in the field, `s.g()` | js, erlang `9`; rust (not reached) | `9`, all three |
| a class's `twice` in the field, `s.g(k)` | js, erlang `10`; rust (not reached) | `10`, all three |
| rust `classes/`, `functions/` | pass | pass (2386) |
