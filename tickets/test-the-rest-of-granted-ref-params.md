---
created: 2026-12-04
---
# Test the rest of granted ref params

Follow-up to `a-ref-param-holds-a-granted-address-across-functions` (`5679b469`), from review.

Today: its code handles these; no test covers them.

Expect: tests of each, added to `__tests__/operators/actor_entries.test.js`.

## Runtime

- **A write grant passed on as a read:** `g(&x)` from a `*` param, named in what the parent asked for.
  Today only `*` to `*` is tested.
- **A read through recursion:** `dots!` in the recursive case only writes `x`. A recursive
  function that reads the entry at each level.

## Compile errors

One source per case, each from `src/entry_grants.js`, which refuses:

- A local ref granted to a function that takes addresses ("… takes an address, and a local ref
  has none").
- `*x` passed on from a `&` param ("'x' is granted for reads, so it passes on as '&x'").
- `x <- …` on a `&` grant.
- `x <| …` on a grant.
- A grant to another file's function whose document param isn't a ref param, and one whose
  sigil doesn't match.

## Found in review, decide while here

Problem: the local-ref error can be wrong: a local lambda given an entry at one call site takes
addresses, so a local ref granted to it at another fails with "grant it to a function declared
in its body", which it already is.

Expect: not decided: fix the message or the rule.
