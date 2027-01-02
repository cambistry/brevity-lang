---
created: 2026-12-30
after: two-function-values-share-an-address-or-have-none
---
# Fix: a function value a nested class hands out to its enclosing class can't be called on js and rust

From the review of `two-function-values-share-an-address-or-have-none` (2026-12-30). On `main` (748ed2e87) and
`t/a-function-value-reaches-the-function-it-names` alike. Not
`a-function-an-actor-in-the-file-hands-out-can-t-be-called-back`: that one's actor is the file's, not a
nested class's.

Problem: a closure or a lambda an instance of a nested class replies, called in its enclosing class.

```brevity
Outer = () -> *{
  Inner = () -> *{
    @mk = (n Integer) -> {
      g = (x Integer) -> x + n
      return &g
    }
    @plain = (n Integer) -> {
      return (x Integer) -> x + n
    }
  }
  @run = (n Integer) -> {
    f = Inner().mk(n)
    return f(1)
  }
  @runPlain = (n Integer) -> {
    f = Inner().plain(n)
    return f(1)
  }
}
@nestedClosure = { return Outer().run(5) }
@nestedLambda = { return Outer().runPlain(5) }
```

```
→ { id: '1', op: 'nestedClosure', fr: 'c' }
js, rust  ← { id: '1', ex: { nestedClosure: 'error' }, to: 'c' }
erlang    ← { id: '1', re: 6, ty: 'Integer', to: 'c' }
→ { id: '2', op: 'nestedLambda', fr: 'c' }
js, rust  ← { id: '2', ex: { nestedLambda: 'error' }, to: 'c' }
erlang    ← { id: '2', re: 6, ty: 'Integer', to: 'c' }
```

With an overload in place of `g` (`g << (t Text) -> n`), rust replies `re: null`.

Expect: both reply 6 on every target; which function the call reaches is the front end's, by the value's
address.

Tests: a runtime test, every target, beside `__tests__/functions/closures_per_construction.test.js`.

## Waits on

- `two-function-values-share-an-address-or-have-none` (Accepted, not landed; on `t/a-function-value-reaches-the-function-it-names`): it settles a function value's address in the front end, which "which function the call reaches … by the value's address" builds on. Fixed on `main` first, this would be redone against that branch.
