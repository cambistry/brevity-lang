---
created: 2026-12-31
after: a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes
branch: t/fix-a-hole-reading-a-param-says-the-param-is-not-defined
---
# Fix: a hole reading a param says the param "is not defined"

Found building the web board's cards (notes/web-board-rewrite-2026-12-31.md).

Problem:

```brevity
use document
use :p = HTML
row = (i Integer) -> <p>{{ i }}</p>
document.body().append!(row(1))
```

fails with `'i' is not defined`, and so does `{{ "#{i} of #{n}" }}`, where only a snapshot reads `i`. `i` is defined; the hole, lifted to an actor function, has lost it.

Expect (superseded 2027-01-02, see the send-back below): Expect: a hole reads only its actor's state (notes/live-text-holes-2026-12-05.md), so `{{ i }}` is refused saying so: a hole can't read `i`, a name of the function it's written in, and `#{ }` reads it once. A `#{ i }` snapshot inside a hole is kept in a hidden cell, as the note's "A snapshot of a changing cell" says, and compiles.

## Done

- **The rule, as the newest note has it:** notes/live-text-parts-2026-12-06.md says a live string's `#{ }`s "may read its params; its holes may not". It supersedes the hidden `*Text` snapshot cells of live-text-holes-2026-12-05.md ("A snapshot of a changing cell"). So `{{ "#{i} of #{n}" }}` keeps no cell: the hole reads `i`, and it's refused as `{{ i }}` is. The form that reads the param is a snapshot outside the hole: `<p>#{i} of {{ n }}</p>`, which compiles.
- **`src/extract_passes.js`** (`synthesizeTemplateClosures`):
  - Live strings and whole-text content already refused a local name. An element's `{{ }}` child and a live node slot didn't: each was lifted to an actor function, which then failed on the name.
  - Each now refuses where it's written:
    - `A '{{ }}' hole reads 'i', a name local to where it's written: a hole reads only its actor's state, and '#{ i }' reads it once`;
    - `A node slot that reads a cell is followed live, and it reads 'i', …: a live slot reads only its actor's state`.
  - `firstNameIn` stopped at a lambda. It now reads into one, less the names the lambda binds, so a slot's `over` function reading the outer function's `i` is caught, and its own `x` isn't.
- **Test:** `__tests__/front/xml/element_hole_locals.front.test.js`:
  - refused: a function's param, a param a snapshot in the hole reads, an `over` lambda's param around the hole, and a lambda in a live slot reading the function's param;
  - compiles: a cell beside a snapshot of the param, and a lambda's own param shadowing the function's.
  - Front: 6054 pass. js: 5136 pass.

### Probed (js compile, main | branch)

| form | main | branch |
|---|---|---|
| `row = (i Integer) -> <p>{{ i }}</p>` | `'i' is not defined` | `A '{{ }}' hole reads 'i', …, and '#{ i }' reads it once` |
| `<p>{{ "#{i} of #{n}" }}</p>` | `'i' is not defined` | the same refusal |
| `{ over(xs) (x Integer) -> <p>{{ x }}</p> }` at file level | `'x' is not defined` | `A '{{ }}' hole reads 'x', …` |
| `row = (i Integer) -> <div>{ over(xs) (x Integer) -> <p>#{i}</p> }</div>` | `'i' is not defined` | `A node slot that reads a cell is followed live, and it reads 'i', …` |
| `<p>#{i} of {{ n }}</p>` | compiles | compiles |

## Sent back from review (2027-01-02)

The user decided (notes/a-live-hole-reads-what-is-in-scope-2027-01-02.md): a `{{ }}` hole reads
what's in scope where it's written, params included, and is live when it reads a cell. In mixed
content `{{ x }}` is `{ Text(x) }`. So the branch's refusals are the wrong way round, and the
Expect's hidden snapshot cell goes too.

| Program (each with `use document`, `use :p = HTML`, `n *Integer = 3`, and `document.body().append!(row(1))`) | main | branch | Expect |
|---|---|---|---|
| `row = (i Integer) -> <p>{{ i }}</p>` | `'i' is not defined` | refused: a hole reads only its actor's state | compiles: the text `1`, not live |
| `row = (i Integer) -> <p>{{ "#{i} of #{n}" }}</p>` | `'i' is not defined` | refused | compiles: `1 of 3`, then `1 of 4` after `n <- 4` |
| `row = (i Integer) -> <p>#{i} of {{ n }}</p>` | compiles | compiles | compiles |
| `row = (i Integer) -> <div>{ over(xs) (x Integer) -> <p>#{i}</p> }</div>` (`xs *List[Integer] = [1]`) | `'i' is not defined` | refused: a live slot reads only its actor's state | compiles, live on `xs`, each `<p>` reading the call's `i` |
| `row = (i Integer) -> <p title={{ i }}>x</p>`, and `title="{{ i }}"` | `'i' is not defined` | `'i' is not defined` | compiles |

Before readying again:
1. Drop the refusals of a hole or live slot reading a local name (`src/extract_passes.js`).
2. A hole or live slot that reads a param or a local, and a cell, carries that making's values as a
   closure carries its captures: each making's hole has an address of its own, and its
   subscription ends with `$unsub` when its element goes.
3. A hole that reads no cell compiles. Its warning is `a-hole-that-reads-no-cell-is-warned`.
4. The same in an attribute, bare and quoted, and in a function's live string.
5. Tests: front tests that each row compiles; dom tests of the live rows, two calls of `row` with
   different `i` and a change of `n`, each showing its own `i`, and the `$unsub` of a removed row's hole.

## Waits on

`a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes` (Accepted, not landed, 2027-01-02). The send-back's item 2, a hole that carries its making's values with an address of its own a making and is replayed when its cell changes, is a `$sub` to a closure's construction. That branch (`t/a-subscription-and-a-relay-reach-their-subscriber`) builds it on every target. On `main` a subscription to a local closure isn't replayed.
