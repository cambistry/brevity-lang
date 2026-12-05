# A service's function as a value: `&Svc.foo` — 2026-12-04

Implements the spelling `zero-arity-calls-2026-11-06.md` decided ("a member's function is
`&svc.foo`, not `svc.&foo`"; ticket `reference-to-a-foreign-function-svc-fn-not-svc-fn`).

## Decision

- **`&Svc.foo` is the function `foo` of the service `Svc`, as a value:** held in a name, called
  through (`f("c")`), or given to a List function (`List.map(xs, &Echo.echo)`). The `&` takes the
  whole path; `Svc.&foo` is no form.
- **It is a lambda of the function's params that calls it** (`(x Text) -> Svc.foo(x)`), its params
  typed from the service's document. A call through it is the service's call, sent from the
  lambda's address (`:held:f`).

## Defaults taken

- **A service's functions only.** `&name.member` on anything else (a cell, an instance held in a
  name, a published cell's live read-ref) is an error naming the form; those are the note's
  follow-ups.
- **An overloaded function is refused:** a lambda picks one signature, so the error asks for a
  lambda of the args meant.
