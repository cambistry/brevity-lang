---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/2f8f60bd242d1ed106607689d17333fc387469b0
---
# Fix: a capturing lambda beside a Dir entry, in a function, is unhandled

Found building `the-board-model-places-cards-in-columns` (js, through opre). In a function of
the file that reads or writes a Dir's entry, a lambda that captures one of the function's params
is sent to (`~_lambda_7`) but has no arm: the call fails `{ '~_lambda_7': 'unhandled' }`.

```brevity
use Dir
lists = Dir[Text]("lists/*")
drop! = (status Text, card Text) {
  l Text | null = lists[status]
  held List[Text] = Text.lines(l ?? "")
  left List[Text] = List.filter(held) (c) { c != card }
  if List.contains(held, card) { lists[status] <- List.join(left, "\n") }
}
@place! = (card Text, status Text) { drop!(status, card) }
```

The generated js holds the function twice: as a method called directly (its lambda numbered
after every other, with no arm) and as the `~drop!` arm. Without the Dir entry the same shape
runs (a capturing lambda in a `!` function called from a handler replies right on js, erlang and
rust), so the Dir lowering (`lowerFileViews`, `src/type_namespaces.js`) is the likely cause: the
lambda numbered again after the arms were made.

Want: the lambda handled, with an `fs` test. `kanban/bv/lists.bv`'s `drop!` uses
`List.before` / `List.after` until then.
