---
created: 2026-12-02
---
# Q: which of the bv board's own behaviours should board.mjs adopt, or the bv board drop?

From a comparison of `kanban/board.mjs` (B) with `kanban/bv` (2026-12-02). The bv board does these
and B doesn't:

- **Edit conflicts:** `e` edits through `.scratch/<slug>.md` and refuses to save over a file that
  changed meanwhile, saying `saved`, `unchanged`, a conflict or `missing` (`view/editor.bv`). B
  edits a temp file and overwrites.
- **Version-checked writes:** delete, claim and release act only if the file is unchanged since
  read (`model/tickets.bv:223-227`, `model/claims.bv:76-90`). B acts unconditionally.
- **Slugs:** an ASCII table (`ß` → `ss`, `ø` → `o`, `model/tickets.bv:157-198`); B's NFKD drops
  what doesn't decompose (`stra-e`).
- **The fault line:** `fault in <actor>, <op>: see .scratch/faults.log` (`view/faults.bv`).

Decide, for each: B adopts it, or the bv board drops it. Leaning: B adopts the first three (each
is safer or better); the fault line is the bv board's own.
