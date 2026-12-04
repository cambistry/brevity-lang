---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/1e816725014136eb29a2c2c627d10987ac419a6e
---
# Fix: the last value of an arrow block is warned as doing nothing

Problem: `node opre/opre.mjs build kanban/bv` warns twice:

    warning: a value here does nothing: bind it, return it, or remove it (tickets.bv:56)
    warning: a value here does nothing: bind it, return it, or remove it (tickets.bv:13)

Each line is the final value of a `(…) -> { … }` body, and the board uses it: the titles it
shows come from `ticketFrom` (line 56), and `front_matter` (line 13) returns the meta. The values
are returned, so the warning is wrong.

    ticketFrom = (slug Text) -> {
      …
      Ticket(slug: slug, title: title, created: created)
    }

Expected: a block's last value is its result, and isn't warned.

Find: the warning is `src/unused_values.js`. Check whether `-> { … }` and `= { … }` bodies
differ there, and what else that path flags.
