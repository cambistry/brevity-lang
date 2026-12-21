# Each construction of a closure is its own (2026-12-20)

Supersedes the capture layout of notes/session-2026-03-20.md ("captured values = entries in
`self.state` under deterministic keys", one per lambda and name), under which every closure a
site made was one address and one set of captures, each construction overwriting the last.

## Decision (2026-12-19, with the user)

Captures stay home, one set per construction. A closure that captures a name has its site's
address and an id there, last (`#<:make!:g:1>`, `#<:lamWritten:@0:1>`); the actor that made it
keeps its captures under that address. A call through the address, from anywhere, reads the
captures of the construction it names. A closure that captures nothing keeps its site's address
(`#<:lam:@0>`).

- Ids are counted per site, from 1, by the actor that holds the site.
- Captured values never leave the actor, and its state serializes as before.
- Only a construction that was made answers (2026-12-20, from review): an id never made, an id
  after a site whose closures capture nothing, and a capturing site's own path (`:make!:g`) are
  unhandled, as any address nothing answers is.
- A closure's call to itself, by its name in its body, is its own construction's: it reads the
  captures it was made with, whichever construction the site made last.

## Options considered

1. **Captures stay home, one set per construction** (chosen). Nothing private crosses to another
   actor; the sets accumulate, so a construction's captures need a lifetime.
2. **Captures travel in the value**: a closure is its address and its captured values, sent with
   its args. Nothing accumulates, but whoever holds the closure holds what it captured, and a
   function value's wire form changes.

## Open

- When a construction's captures are dropped (`when-a-closure-construction-s-captures-are-dropped`).
- An overload written in a body keeps its clauses' captures in a cell per site
  (`an-overload-s-clauses-from-one-site-share-their-captures`).
