---
created: 2026-12-30
branch: t/fix-rust-a-lambda-in-a-class-s-function-given-an-instance-as-anything-doesn-t-build
---
# Fix: rust: a lambda in a class's function given an instance as Anything doesn't build

From the review of `a-held-actor-isn-t-asked-for-the-type-wanted` (2026-12-30). On `main` (748ed2e87) and
`t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
One = () -> *{
  as Integer = () -> 1
}
K = () -> *{
  @lam = {
    f = (v Anything) -> {
      w Integer = v
      return w + 1
    }
    return f(One())
  }
}
k = K()
@klam = { return k.lam() }
```

```
→ { id: '1', op: 'klam', fr: 'c' }
js      ← { id: '1', re: 2, ty: 'Integer', to: 'c' }
erlang  ← { id: '1', re: 2, ty: 'Integer', to: 'c' }     (on main: the $as went out on the wire, to: null)
rust    doesn't build: error[E0499]: cannot borrow `self.one_instances` as mutable more than once at a time
```

The same lambda at file level builds and replies 2.

Expect: it builds, and replies 2.

Tests: a runtime test, every target, beside `types/held_actor_as.test.js`.

## Done

Commit ab2b9842b on `t/fix-rust-a-lambda-in-a-class-s-function-given-an-instance-as-anything-doesn-t-build`.

- **Cause:** not the ask. In a class, a call through a function value (`callFnCode`, src/codegen/rust/expressions.js) built its payload inside the arg list of `self.bv_rooted_call(…)` and of the class's dispatch. A construction in the args (`One()`) borrows `self` mutably while the call already holds it, which is E0499.
- **Fix:** the payload is bound (`let _pl = …`) before either call is made. Rust codegen only, and the emitted shape alone: nothing is decided there.
- **Tests:** `types/lambda_in_a_class_given_an_instance.test.js`, the ticket's script, which replies 2 on every target.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `klam`, on main | not probed | not probed | E0499, doesn't build |
| `klam`, on the branch | 2 | 2 | 2 |
| tests: the new test on 4 targets; js; rust | 4; 5137; 5137 passed, shuffled | | |
