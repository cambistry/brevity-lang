---
created: 2026-12-30
branch: t/fix-a-launched-call-on-a-coerced-actor-in-a-lambda-goes-out-on-the-wire
---
# Fix: a launched call on a coerced actor in a lambda goes out on the wire, and the same statement is refused in a handler

From the review of `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails` (2026-12-30). On `main`
(748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem: a launched call (`...`) written on a coercion, in a lambda, goes out on erlang and rust.

```brevity
Box = () -> *{
  k *Integer = 0
  @ping. = { k <- k + 10 }
  @k = { return k }
}
@bare = (an Anything) -> { return an }
@launch! = {
  b = Box()
  f! = () -> {
    w = @bare(b)
    (w as Box).ping()...
    return (w as Box).k()
  }
  return f!()
}
```

```
→ { id: '4', op: 'launch!', fr: 'c' }
js      ← { id: '4', re: 10, ty: 'Integer', to: 'c' }
erlang  ← { id: '3', op: 'ping.', fr: ':launch!:f!', to: null }
        ← { id: '4', re: 0, ty: 'Integer', to: 'c' }
rust    ← { id: '2', op: 'ping.', fr: ':launch!:f!', to: 'box/2' }
        ← { id: '4', re: 0, ty: 'Integer', to: 'c' }
```

Bound first (`x = w as Box; x.ping()...`), it replies 10 on every target.

Problem: the same two lines in a handler's body don't compile: `'( … )' is a value, and nothing uses it:
bind it, return it, or remove it`.

```brevity
@inHandler! = {
  b = Box()
  w = @bare(b)
  (w as Box).ping()...
  return (w as Box).k()
}
```

Expect: one rule for the statement, in a handler and a lambda alike: a launched call on a coercion is a
statement, run in process when the actor is this program's, so both reply 10 on every target. Which actor it
goes to is the front end's `to`.

Tests: a runtime test, every target, of each, beside `functions/reply_untyped_names.test.js`.

## Done

Commit 5945966ac on `t/fix-a-launched-call-on-a-coerced-actor-in-a-lambda-goes-out-on-the-wire`.

- **Cause:** two paths.
  - In a lambda: the in-place `as` of a class has no descriptor, so as_check dropped the claim and left the call on `w`, an Anything, addressed as a value.
  - In a handler: the parser read a line opening with `(` as a paren group's value (`lineValue`), and writer_body refused it.
- **Fix:**
  - parser: a line opening a paren group with a member read or called on it (`(…).m`) goes to the standalone-call branch, as `x.m()` does.
  - as_check: `hoistAskedReceivers`, run for each statement, binds a receiver claimed as a class of this program, and asks it (`checked`), as `x = w as Box` does. The call's `to` names the bind. It stays out of lambdas, branches and a short-circuit's right operand. A dependency's class (`(w as Svc::Counter).get()`) stays a claim, as `public_class_across_files` expects, and its call goes to the address given.
  - effects: `isReadCall` takes a receiver's classes from its in-place claim, so `(w as Box).k()` discarded in a writer is refused, as `x.k()` is. It had replied self silently.
- **Tests:**
  - `functions/launched_on_a_coercion.test.js`: the lambda form and the handler form each reply 10, on every target.
  - `front/types/coerced_receiver.front.test.js`: the receiver is asked, and each call goes to its bind. A discarded read in a writer is refused.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| lambda, handler, on main | not probed: as the ticket states | | |
| handler, on the branch's base (the compile) | refused: "'( … )' is a value" | | |
| lambda, handler, on the branch | 10, 10 | 10, 10 | 10, 10 |
| lineal (`-->`) writer, `(w as Box).k()` last | refused (discarded), as with a bound name | not probed | not probed |
| braced, `(w as Box).k()` as the last line | 0 | not probed | not probed |
| tests: 4 targets on the files touched; front; js; erlang and rust on types, functions and classes | 332; 6050; 5138; 6804 passed, shuffled | | |

## Sent back from review (2027-01-02)

The new hoist (`hoistAskedReceivers`) lifts the ask out of an expression-bodied lambda, so the lambda's capture is lost:
```brevity
Box = () -> *{
  @k = { return 7 }
}
@bare = (an Anything) -> { return an }
@r = {
  w = @bare(Box())
  g = () -> (w as Box).k()
  return g()
}
```
```
→ { id: '1', op: 'r', fr: 'c' }
← main, js and erlang: { id: '1', re: 7, ty: 'Integer', to: 'c' }
← branch, js:          { id: '1', ex: { r: 'error' }, to: 'c' }
   branch, erlang: doesn't build ("variable 'W' is unbound"); rust: doesn't build (E0425, cannot find value `w`)
```

Before readying again:
1. The hoist stays inside a lambda's body, whatever the lambda's form.
2. A test of the program above, on every target.
