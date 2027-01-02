---
created: 2026-12-30
branch: t/fix-a-function-value-from-another-actor-or-the-wire-held-as-anything-goes-out-as-text-on-js
---
# Fix: a function value from another actor or the wire, held as Anything, goes out as Text on js

Found reviewing `a-dynamic-value-is-read-by-its-slot-s-type` (2026-12-30); `main` 45ea535e2 has it.

Problem: a function value another actor hands out, or one sent in at an `Anything` param, held as
Anything, goes out on js as escaped Text; rust does so for an inner actor's. erlang gives its own `%f` tag.

```brevity
A = actor { h = { 5 }; @give = { return &h } }
idA = (a Anything) -> a
@fromA = { return idA(A.give()) }    \ js: Text, escaped; erlang: ['%f', …]
@inbound = (a Anything) -> a         \ sent a '%f' value: js Text
```

## Expect

Its own `%f` tag on every target.

Tests: a runtime test of each on every target.

## Done

Commit 069b230d7 on `t/fix-a-function-value-from-another-actor-or-the-wire-held-as-anything-goes-out-as-text-on-js`.

- **Cause:** two paths.
  - The front end held an arg given to `Anything` as a function value (`argHeld`, `kind: 'lambda'`) only when it was written there or a `&` of a name, never a call's reply of a function's type. rust then held it as a plain String, which is Text.
  - js's `_bvDyn`, which reads a dynamic value in by its message tag, made an address value only for an actor's tag, so a `%f`-tagged one stayed a string.
- **Fix:**
  - src/slot_tags.js `heldAsOf`: any value whose type is a function is held as a function value of that type. This is the front end's rule, taken by every target.
  - js, an arg bound to a param of Anything or a union (`wrapParam`): a string under a `%f` tag is a `_bvFn` carrying that tag, called by sending to its address, as `jsLambdaArg` makes one. A first try made it a `BvAddr` in `_bvDyn`, which every by-tag read goes through. That broke every callback sent to a function-typed param (wire `callback` and `lambda_to_reading_param`, js only), since js calls a string or a callable and a `BvAddr` is neither.
- **Not this ticket:** `h = { 5 }`, its reply inferred, goes out as `["%f", { re: [] }]` on every target, the direct reply included. That's `fix-a-value-of-a-function-with-an-inferred-reply-is-typed-as-replying-nothing`, in Exterminate. The tests declare `h`'s reply.
- **Tests:**
  - `functions/function_value_as_anything.test.js`: another actor's, and one sent in, each with its own `%f` tag, on every target.
  - `front/values/function_value_held.front.test.js`: a call's reply of a function's type, given to Anything, is held as a function value.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `fromA`, on main | escaped Text | `%f` | escaped Text |
| `inbound` (`#<other:f>` under `%f`), on main | escaped Text | `%f` | `%f` |
| both, on the branch | `%f`, each its own | same | same |
| `A.give()` returned directly | `%f` | same | same |
| tests: the new test on 4 targets; front; js; erlang; rust | 8; 6049; 5138; 5138; 5138 passed, shuffled | | |
| the wire `callback` test's five calls, first try / now | errors / 5, 5, 5, 3, 4 | 5, 5, 5, 3, 4 | 5, 5, 5, 3, 4 |
| after the fix: wire; the new test on 4 targets; js | 272; 8; 5138 passed | | |

## Sent back from review (2027-01-02)

The ticket's two cases are fixed on every target. But `heldAsOf` also catches a call's reply of a
function's type, and js now sends its packed reply whole; and a typed bind of Anything still goes
out as Text everywhere:
```brevity
own = () : Integer -> { 6 }
give = () -> &own
idA = (a Anything) -> a
@fromCall = { return idA(give()) }
@local = {
  x Anything = give()
  return x
}
```
```
→ { id: '2', op: 'fromCall', fr: 'c' }
← main, js:            { id: '2', re: '\\#<:~own>', ty: 'Text', to: 'c' }
← branch, js:          { id: '2', re: { positional: ['#<:~own>'], named: {}, positional_types: null, named_types: null }, ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' }
← branch, erlang/rust: { id: '2', re: '#<:~own>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' }
→ { id: '3', op: 'local', fr: 'c' }
← main and branch, js/erlang/rust: { id: '3', re: '\\#<:~own>', ty: 'Text', to: 'c' }
```
`x Anything = A.give()` (another actor's) is the same as `@local`.

Before readying again:
1. js takes a held call's reply out of its packing, as erlang and rust do: `fromCall` replies `re: '#<:~own>'` with its `%f` tag.
2. A typed bind of Anything holds a function value as one, own and another actor's: `local` replies the same.
3. Runtime tests of `fromCall`, `local` and the other actor's bind, on every target.
