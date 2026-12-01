---
created: 2026-11-27
---
# js: an empty List equals null

On js the empty List is held as null (a list is `{ head, tail }`, ending in null), so `xs == null` is true for `[]`:

```brevity
use Svc = "svc.bv" as { maybe () -> (List[Integer] | null) }
@g = {
  xs List[Integer] | null = Svc.maybe()
  return xs == null
}
```

Sent `re: [[]]`, js replies `true`; erlang and rust reply `false`. A List arriving from another actor is told from null on its wire form (`_bvWireList`, see null-as-list-from-a-remote-passes-on-js), but once held, the two are the same value on js.

Want: `[] == null` is false on every target, and a `List | null` value remembers which it is.

## Done (2026-11-29)

- js: the empty List is `_L_NIL`, a frozen empty array (`src/codegen/javascript/preambles.js`),
  not null, so `[] == null` is false and a `List | null` keeps which it holds. A list ends in it,
  or in any empty array or null (`_L_END`: a copied value may hold a fresh `[]`); every List
  function, `as`, equality, `first`/`empty?` and list destructures end there. It goes on the
  wire as `[]`. A missing element (`at` out of range, `last` of none) is still null.
- A list destructure checks for each element it takes (it threw reading `.head` off null).
- erlang and rust: the rest of a list (`[h, ...t] = [42]`) is the empty List, not null, as on js.
  `__tests__/core_types/list.test.js`'s case says so.
- Tests: `__tests__/core_types/empty_list_and_null.test.js` (every target).
