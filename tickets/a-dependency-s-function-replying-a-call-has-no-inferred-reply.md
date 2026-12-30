---
created: 2026-12-08
---
# Fix: a reply isn't inferred through a dependency's call, nor from a lambda's last local

Problem: `kanban/bv/model/tickets.bv` has `@slug_of = (title Text) -> slugify(title)`, and
`slugify`'s reply is Text. In `kanban/bv/__main__.bv`, `to = Tickets.slug_of(newSlug)` is refused:
"'to' needs a type: nothing gives its value one". The bind had to be written `to Text = …`
(a5a996b9). A dependency's call is typed through its function's replies, but a reply that is itself
a call to another of its functions isn't followed.

Expect: it is followed, so `to = Tickets.slug_of(newSlug)` compiles, `to` a Text.

## From `a-map-whose-lambda-ends-in-its-own-local-has-no-reply-type` (merged 2026-12-29)

_Fix: a map whose lambda ends in its own local has no reply type_

### Problem

A handler replying a `List.map` whose lambda's block ends in a local it bound is refused, on
every target, `main` included (3063d3a5):

```brevity
@f = (hs List[Integer]) -> List.map(hs) (h Integer) -> {
  y Integer = List.sum(List.take(hs, h))
  y
}
```

"A reply's value has no type: nothing gives one. Write it: 'v T = …', then reply v". The same with
`n Text = …; n`. A lambda of one expression (`(w Integer) -> { Math.min(h, w) }`) types today, and
so does the map bound typed first (`ys List[Integer] = List.map(…)`, then `ys`). `y` is typed, so
the lambda's reply should be `Integer` and the map's `List[Integer]`.

Found probing `the-bv-board-builds-and-runs-on-rust`.

### Expect

The map's type taken from its lambda's last value, a local's declared or inferred type included;
a runtime test on every target.

## Merged from

- `a-map-whose-lambda-ends-in-its-own-local-has-no-reply-type`

Each holds its own history. Title before the merge: _Fix: a dependency's function replying another function's call has no inferred reply_.
