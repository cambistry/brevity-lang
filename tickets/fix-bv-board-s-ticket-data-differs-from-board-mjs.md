---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/dc51e79f0761a61ce7abd360cbaf526c6f4e2674
---
# Fix: the bv board reads and writes ticket data differently from board.mjs

From a comparison of `kanban/board.mjs` (B) with `kanban/bv` (2026-12-02).

Problem:
- **`n` writes a `status:` line** into the new ticket's front matter
  (`kanban/bv/model/tickets.bv:36-40, 146`). A ticket's column lives only in `.kanban/lists/`;
  B writes `created:` alone (B:611).
- **Title.** B takes the first line matching `^#\s+` (B:76). The port takes the text after the
  first `# ` anywhere in the body (`tickets.bv:83`), so a `C# ` above the heading is misread.
- **Path-form list lines.** B reads `kanban/tickets/<slug>.md` and `kanban/finished/<slug>.md`
  lines as the slug, writes them back as slugs, and drops a line that isn't one (B:99-108). The
  port takes any trimmed line as a slug (`model/lists.bv:43-48`): it shows as "not found here".
- **Claim line.** The port always says `, X ago`, giving `NaNd` when `since` doesn't parse, and
  `last activity` whenever the text differs (`__main__.bv:1036-1050`); B only when it parses
  (B:222-229).
- **`KANBAN_STALE_HOURS`** is truncated to an Integer (`Math.to_integer`); B takes a fraction
  (inferred).

Expected: as B, in each of these.
