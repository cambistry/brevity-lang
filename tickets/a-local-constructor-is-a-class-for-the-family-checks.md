---
created: 2026-12-22
after: an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse
---
# A local constructor should be a class for the family checks

Follow-up of `an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse` (decision 3, `notes/an-actor-literal-is-a-value-anywhere-2026-12-22.md`): "a
function answering a new actor is a class, wherever it's bound ... the family checks (`k mk`)
hold where the name is in scope".

Today: that branch builds `mk = (n Integer) -> *{ … }`, `F`'s block body returning one and `G`
returning one of two as functions whose reply is an instance of the literal's class (`Lit__N`,
a name the source can't write). Nothing makes `mk`, `F` or `G` a class:

```brevity
@go = {
  mk = (n Integer) -> *{ @get = { n } }
  take = (k mk) -> k.get()       \ a param of mk's family
  return take(mk(3))
}
```

## Expect

- `k mk`, `mk::x` and the like resolve where `mk` is in scope, `k F` taking what `F` built,
  and `k G` the union of its paths' instances; refused for an actor from elsewhere; a runtime
  test on every target and compile tests for the refusals.

## Waits on

`an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse` (blocked on design, 2027-01-02). That branch builds the literal's class (`Lit__N`) that this ticket's family checks resolve.
