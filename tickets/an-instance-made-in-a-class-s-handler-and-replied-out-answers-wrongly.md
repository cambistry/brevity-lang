---
created: 2026-12-22
---
# Fix: an instance made in a class's handler and replied out answers wrongly

Found probing
`an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse`; on
`main` as on that branch.

Problem:

```brevity
Outer = (k Integer) -> *{
  inner = (k Integer, j Integer) -> *{ @get = { k + j } }
  @make = (j Integer) -> { return inner(k, j) }
}
@n2 = (k Integer) -> { Outer(k).make(1).get() }   \ expect 41, given 40
```

`n2` with 40: js `ex: { n2: 'error' }`, rust `re: 0` (erlang not probed). Called where it's made
(`twice = inner(k, j); return twice.get()`) it's right.

## Expect

- `n2` replies 41 on every target, a runtime test. Check against
  `an-inner-actor-names-the-actor-around-it-by-its-root-path` (in Review): the inner instance's
  address as replied out of `Outer`'s instance.

## Rechecked (2026-12-29, `main` 6e6837d42)

`main`: js an error, rust `0`, erlang `41`, right. The one bug of its group that is js's and rust's and not
erlang's, so it's kept as it is.
