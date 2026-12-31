---
created: 2026-12-08
blocked: design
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

## Sent back from review (2026-12-31)

Reviewed at 56eae2244. The in-file replies are right; the ticket's own case, a dependency's caller, isn't:
the document a dependency hands its callers (`extract(source).interface.service`, read after compile, as
`wire/host.mjs` builds it) types a reply inferred through the file's own function `Anything`, on `main`
and the branch alike. The caller compiles only because an `Anything` bind is accepted: `to` is
`Anything`, not Text.

```brevity
slugify = (t Text) -> Text.lower(t)
@slug_of = (title Text) -> slugify(title)
@low = (title Text) -> Text.lower(title)
@sizes = (ts List[Text]) -> List.map(ts) (t Text) -> {
  n = Text.size(t)
  n
}
```

Its document:

```
slug_of: [{ args: ['Text'], re: ['Anything'], writes: false }]     expect re: ['Text']
low:     [{ args: ['Text'], re: ['Text'], writes: false }]
sizes:   [{ args: [['%t','List',['Text']]], re: ['Anything'], writes: false }]     expect re: [['%t','List','Integer']]
```

A caller given it:

```brevity
use Tickets = "T"
@go = (s Text) -> {
  to = Tickets.slug_of(s)
  return :to
}
```

types `go`'s reply `{ to: 'Anything' }` (its document); as it runs the tag is the value's (`ty: { to: 'Text' }`).

The test's three cases are all in one file, so none crosses a dependency; and the board's
`to = Tickets.slug_of(newSlug)` now holds an `Anything` where it held a Text.

1. A file's document types each public function's reply as the typer infers it: through a call to
   the file's own function (`slug_of`: `re: ['Text']`), and through a map whose lambda ends in a
   local (`sizes`: a List of Integer).
2. `to = Tickets.slug_of(newSlug)` in the board types `to` a Text.
3. A runtime test with a dependency, the caller compiled against the dependency's own compiled
   document, every target, `go` replying with its document's `re: [{ to: 'Text' }]`.

## Blocked (2026-12-31): where the document's reply types come from

The send-back's item 1 is a choice of where the document is typed. `extract` builds it
(`serviceShape` › `fnShape` › `returnShapes`) before the typer runs: a reply's type there is the
field's `ty` where the typer has set one, which it never has at extract, else `inferType`'s
(`src/type_infer.js`), which reads a builtin's reply (`Text.lower`) but not a call to the file's
own function, nor a map's lambda's last local. The typer (`src/typing.js`) runs only in `compile`,
after the passes that rename classes and lower the tree the document builder reads; `typing.js`
calls `inferType` a thing on its way out.

- **A. The document from the typed tree.** `compile` builds it after typing, and the host and the
  test helpers take a dependency's document from there; `extract`'s `interface.service` goes, or
  holds only what's needed before a compile. One inference, the typer's; a restructure of the
  document builder onto the lowered tree (renamed classes, lowered replies).
- **B. `extract` types its tree.** The front end run on a copy at extract, the document read off
  it. One inference; the front end run twice a build.
- **C. `inferType` follows a call to the file's own function** (that function's `returnShapes`,
  guarded against a cycle) and a lambda's last local. Small; a second copy of the typer's reply
  rule, which "one rule, decided once" sends back.

Lean: A, as the direction `typing.js` names (one typer); C only as a stopgap with A filed.
Items 2 and 3 (the board's `to` a Text; a runtime test across a dependency) follow whichever.
