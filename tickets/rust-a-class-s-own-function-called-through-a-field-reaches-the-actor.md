---
created: 2026-12-14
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
