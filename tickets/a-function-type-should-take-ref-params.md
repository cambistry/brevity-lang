---
created: 2026-12-29
---
# A function type should be able to take ref params

From `a-grant-reaches-a-callee-known-by-value-or-by-its-document`, which refuses a grant to a
function held as a value (the user, 2026-12-29).

Today: a function type can't say that a param is a ref. `(*Integer) => ()` doesn't parse ("Expected
identifier or type in function type input"), so a function held as a value can't be granted a cell
or an entry. A closure that makes the call by name does the job: `twice!(() -> { bump!(*a) })`.

Expect: a function type takes `*T` and `&T` params, and a grant through a value of that type is
checked against it, as one to a function known by name is:

```brevity
a *Integer = 0
bump! = (n *Integer) -> { n <- n + 1 }
twice! = (f (*Integer) => (), n *Integer) -> {
  f(*n)
  f(*n)
}
@go! = () -> { twice!(&bump!, *a) }
```

Decide:

- Whether a function with a `*T` param fits a type with a `&T` one, or the reverse.
- How it stands in a function value's wire tag (`%f`'s `args`), with
  `design-ref-params-in-service-documents`.
- A local ref has no address: whether it can be granted through a held function
  (`a-local-ref-granted-beyond-its-body-gets-an-address`).

See notes/granted-entries-2026-12-01.md.
