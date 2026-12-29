---
created: 2026-12-19
---
# Fix: A handed-out private function called from outside the file is unhandled

Follow-up of `an-in-file-request-s-fr-is-rooted-at-the-file`. Found 2026-12-19 on `main` and that
branch, the same on js, erlang and rust.

Problem: a private function value the file hands out is answered in the file (`k = A.give(); k()`),
but a call from outside through it isn't:

```brevity
A = actor {
  h = { 5 }
  @give = { return &h }
}
own = { 6 }
@aH = { A.give() }
@ownH = { return &own }
```

| Hand-out | Value | Call back from `c` | Reply |
|---|---|---|---|
| `ownH` | `#<:~own>` | `{ op: '~own', to: ':~own', fr: 'c' }` | `ex: { '~own': 'unhandled' }` |
| `aH` | `#<:~A:~h>` | `{ op: '~h', to: ':~A:~h', fr: 'c' }` | `ex: { '~h': 'unhandled' }` |

`notes/functions-as-values-2026-11-27.md`: "A call through the value reaches the function." From
outside, a private function not handed out is unhandled, rightly (`public_class.test.js`, "outside,
an actor's private functions don't answer").

## Open

Expect: not decided.

Decide:
- Whether a handed-out private function answers a caller outside the file, and whether only once
  it's been handed to that caller (a grant), as a cell's address is (`src/entry_grants.js`).

## Closed (2026-12-29)

Merged into `a-function-an-actor-in-the-file-hands-out-can-t-be-called-back`.
