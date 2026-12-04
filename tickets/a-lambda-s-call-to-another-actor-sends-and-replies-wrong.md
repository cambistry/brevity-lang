---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/399e252bb1bf30b9c235b25ee5110e99e12f2056
---
# Fix: a lambda's call to another actor sends its args, and gives its reply, wrong

Found in `a-read-made-answering-a-sub-goes-out-as-a-sub`, which it blocks (its case is
`map slugs, (slug) -> tickets[…].title`: a lambda that reads another actor).

```brevity
use Svc = "./svc"          \ :s answers add(Integer, by: Integer) and twice(Integer)
@keys *List[Integer] = [1]
@named = {
  xs List[Integer] = List.map(@keys, (k Integer) -> Svc.s.add(k, by: 10))
  return xs
}
@plain = {
  xs List[Integer] = List.map(@keys, (k Integer) -> Svc.s.twice(k))
  return xs
}
```

A plain call, no subscription:

- **js:** `by:`, a named arg, is taken for a capture (`this.#_cap__lambda_0_by = by`):
  `@named` fails `ex: { named: "error" }`. In `@plain` the arg's tag is `null` though `k` is
  typed: `ty: [[null]]`. The lambda's reply isn't awaited (`re = [this.#send(…)]`).
- **erlang:** the program doesn't compile: `variable 'By' is unbound`.
- **rust:** `@plain` replies `[[[2]]]`: each element is the call's reply list, not its value.

Want: a lambda's call to another actor sends its args, positional and named, with their tags,
and gives the call's value, as the same call in the function around it does. Every target,
with a test (`__tests__/services/sub_service_calls.test.js` holds the model).
