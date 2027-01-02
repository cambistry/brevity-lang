# A live hole reads what's in scope (2027-01-02)

Decided with the user, reviewing `fix-a-hole-reading-a-param-says-the-param-is-not-defined`.
Supersedes, in `live-text-parts-2026-12-06.md`: that a `{{ }}` hole "reads only actor state", has
"the same [address] for every making", and that a function's live string's "holes may not" read
its params. Amends `element-content-by-type-2026-12-27.md`: `{{ }}` in mixed content is defined as
below. The rest of both stands.

## Decision

- **In mixed content, `{{ x }}` is `{ Text(x) }`:** a node slot holding a text node, live text by
  shorthand. `Text(x)` is conceptual: `x` read as Text, as its type's `as Text` declaration says
  (a scalar's is built in). A value whose type declares none, an element or a List among them,
  stays refused.
- **A hole reads what's in scope where it's written,** as a slot does: the actor's cells, and the
  function's params and locals.
- **It's live when it reads a cell.** A part that reads a param as well carries that making's
  values, as a closure carries its captures: each making's hole has an address of its own, and
  its subscription ends with an `$unsub` when its holder goes (as a removed element's holes do).
- **One rule wherever `{{ }}` is written:** element content, a live string, a quoted attribute.

```brevity
use document
use :p = HTML
n *Integer = 3
row = (i Integer) -> <p>{{ "#{i} of #{n}" }}</p>
document.body().append!(row(1))
\ "1 of 3"; after n <- 4, "1 of 4"
```

- **A hole that reads no cell never changes.** It compiles; it makes a subscribable value that
  never updates, so the compiler warns (src/warnings.js; ticket
  `a-hole-that-reads-no-cell-is-warned`).

## Reasons

- `{{ }}` has one meaning, live text, everywhere; the brace count says text, not where a name may
  be read.
- A param is as readable in a hole as in `#{ }` or `{ }`: refusing it was the old model's limit
  (one hole function per place, shared by every making), not a rule anyone wanted.
- `{ "{{ x }}" }` says the same thing with more noise.
- The capture machinery exists for closures (`_cap`), and removing a holder already ends its
  holes' subscriptions.

## Lexing

`{{` always opens live text, so a slot whose expression starts with a brace is written `{ {…} }`.
A `}}` closes whatever is open, innermost first, so a slot ending in a block's `}` closes as `}}`.

## Open

1. A hole that reads no cell: made once as plain text, or a hole that never updates. The output is
   the same; the warning stands either way.
