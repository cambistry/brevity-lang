---
created: 2026-12-31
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

Expect: a hole reads only its actor's state (notes/live-text-holes-2026-12-05.md), so `{{ i }}` is refused saying so: a hole can't read `i`, a name of the function it's written in, and `#{ }` reads it once. A `#{ i }` snapshot inside a hole is kept in a hidden cell, as the note's "A snapshot of a changing cell" says, and compiles.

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
