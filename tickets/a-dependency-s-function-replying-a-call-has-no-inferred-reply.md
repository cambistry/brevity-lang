---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-dependency-s-function-replying-a-call-has-no-inferred-reply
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

## Done (2026-12-30)

On `t/every-name-and-call-has-its-type-the-rest` (56eae2244): a test, and the board's bind untyped.
`main` 748ed2e87 infers both replies already, on every target, with no change to `src`:
`@slug_of = (title Text) -> slugify(title)` is typed `(Text) -> (Text)` (its profile, which a
dependency's caller reads), and a map whose block ends in a local, declared or inferred, is a List
of the local's type.

- `__tests__/types/inferred_reply_through_calls.test.js`: `slug_of`, `sums` (a declared local),
  `counts` (an inferred one), every target.
- `kanban/bv/__main__.bv`: `to = Tickets.slug_of(newSlug)`, its `Text` dropped, as the ticket
  expects. The board's suite: 344 passed.

### Probed

On `main` 748ed2e87, no `src` change:

| Shape | js | erlang | rust | browser |
|---|---|---|---|---|
| `slug_of('A B')` | `'a b'`, Text | the same | the same | the same |
| `sums([1, 2, 3])` | `[1, 3, 6]`, a List of Integer | the same | the same | the same |
| `counts([5, 5])` | `[2, 2]`, a List of Integer | the same | the same | the same |
| the board with `to = Tickets.slug_of(newSlug)` | builds (js) | | | |
