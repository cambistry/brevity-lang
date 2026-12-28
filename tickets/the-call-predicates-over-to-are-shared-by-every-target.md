---
created: 2026-12-28
---
# The call predicates over `to` are shared by every target

From the review of `the-erlang-codegen-sends-every-call-by-its-to`. notes/codegen-decides-nothing-2026-12-22.md;
notes/every-call-is-a-message-2026-12-24.md.

Each target that emits calls by their `to` spells out what a `to` means in its own copy of the
same predicates, each reading only `to` and `op`:

| Predicate | js (`main`) | erlang (its branch) | rust (its branch) |
|---|---|---|---|
| `isOutside`: an enclosing actor's function or cell | `javascript/expressions.js` | imports `src/call_to.js`'s | `rust/call_to.js` |
| `upTo`: an owner's place in `enclosingChain` | `javascript/expressions.js` | `erlang/expressions.js` | `rust/call_to.js` |
| `isRemoteNew`: a construction sent to another program | `javascript/expressions.js` | `erlang/expressions.js` | `rust/call_to.js` |
| the remote construction's address (`to.wire`, or an instance and `to.path`) | `remoteNewTo` | `erlRemoteNewTo` | `remoteNewTo` |

`src/call_to.js` exports `isOutside` (the erlang branch), but js and rust keep their own.

## Work

- `isOutside`, `upTo` (the owner's level, throwing for an owner off the chain), `isRemoteNew`,
  and the remote construction's parts (the dependency's wire, or the instance's name and its
  path) from `src/call_to.js`, or as fields the front end writes on the call. Each target keeps
  only how it spells the address.
- The per-target copies removed.
- `erlang/expressions.js`: the comment "How many actors up an enclosing owner is…" moved to
  `upTo` (it sits above `isMemberCall`).

The wire is unchanged: every fixture passes as it is.
