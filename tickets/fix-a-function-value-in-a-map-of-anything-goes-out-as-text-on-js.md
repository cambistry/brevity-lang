---
created: 2026-12-30
branch: t/fix-a-function-value-in-a-map-of-anything-goes-out-as-text-on-js
---
# Fix: a function value in a Map of Anything goes out as Text on js

Found reviewing `a-dynamic-value-is-read-by-its-slot-s-type` (2026-12-30); `main` 45ea535e2 has it.

Problem: on js a function value in a `Map[Text, Anything]` goes out as escaped Text; erlang and rust
give its own `%f` tag.

```brevity
@m = {
  m Map[Text, Anything] = { "a" => (x Integer) -> x }
  return m
}
```

## Expect

Its own `%f` tag on every target, as in a List of Anything.

Tests: a runtime test on every target.

## Done

Commit cd1eb71b5 on `t/fix-a-function-value-in-a-map-of-anything-goes-out-as-text-on-js`.

- **The problem was wider than the ticket says:** every target sent the Map's lambda as escaped Text, and a List of Anything's too. Neither "erlang and rust give %f" nor "as in a List" held when probed, and the ticket's lambdas needed a declared reply to compile in a typed bind.
- **Cause:** the front end holds an arg given to Anything as what it is (`argHeld`), and had nothing for a literal's elements, so each went as its bare value, a lambda as its address string.
- **Fix:**
  - src/slot_tags.js: a List or Map literal bound to a slot whose values are Anything or a union gets `elementsHeld`, or `entriesHeld` for each key and value, by the same `heldAsOf` as an arg. It's set only where some value is held.
  - Contract `ListLiteral.elementsHeld` and `MapLiteral.entriesHeld`, with the printer to match.
  - Each codegen applies its held-arg form (`jsLambdaArg`, `erlHeldArg`, `rustHeldArg`), deciding nothing itself.
- **Tests:**
  - `types/function_value_in_a_collection.test.js`: the Map and the List each with their `%f` tag, and an element taken out and called (3), on every target.
  - `front/values/collection_held.front.test.js`: the held entries and elements, and none for a List of Integer.
- **Landing:** `t/fix-a-function-value-from-another-actor-or-the-wire-held-as-anything-goes-out-as-text-on-js` changes `heldAsOf` too, the rule this branch reuses. The two combine: a call's reply of a function's type in a literal is held too.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| Map and List of Anything with a lambda, on main | escaped Text, both | same | same |
| same, on the branch | `%f`, each its own | same | same |
| bound to Anything (`&a`), given to an Anything param | `%f`, main and branch | same | same |
| an element taken out and called, main and branch | 3 | 3 | 3 |
| tests: the new test on 4 targets; front; wire; js; erlang; rust | 12; 6053; 272; 5139; 5139; 5139 passed, shuffled but wire | | |

## Sent back from review (2027-01-02)

`elementsHeld` / `entriesHeld` are set only for a literal in an `Assign`. The same literal where it
meets any other slot of Anything still goes out as Text, on every target, main and branch alike:
```brevity
mk = () : List[Anything] -> [(x Integer) : Integer -> x]
idL = (l List[Anything]) -> l
c *List[Anything] = [(x Integer) : Integer -> x]
@cell = { return c }
@ret = { return mk() }
@arg = { return idL([(x Integer) : Integer -> x]) }
@nested = {
  l List[List[Anything]] = [[(x Integer) : Integer -> x]]
  return l
}
```
```
→ { id: '3', op: 'cell', fr: 'c' }   ← { id: '3', re: '\\#<:@0>', ty: ['%t', 'List', 'Text'], to: 'c' }
→ op 'ret'                          ← re: '\\#<:~mk:@0>', ty: ['%t', 'List', 'Text']
→ op 'arg'                          ← re: '\\#<:arg:@0>', ty: ['%t', 'List', 'Text']
→ op 'nested'                       ← ty: ['%t', 'List', ['%t', 'List', 'Text']]
```
A local bind, `&own` in a literal, and a rebind `l = [...]` give `%f` on every target.

Before readying again:
1. A List or Map literal holds its function values wherever it meets a slot of Anything: a cell, a
   declared reply, an arg, a nested literal, one rule in the front end.
2. Runtime tests of each row above, List and Map, on every target.
