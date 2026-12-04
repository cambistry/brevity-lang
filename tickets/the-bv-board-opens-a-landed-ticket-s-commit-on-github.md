---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/959958045dcebd2ccea11d29b0edad091484e6ff
---
# The bv board opens a landed ticket's commit on GitHub

Reviewing a backlog means getting from a card in Review to its commit; today that's a hunt
through GitHub Desktop's history. One key, in the list and in the peek, should open it.

## Decision (2026-12-04, the user)
- **The commit goes in the ticket's frontmatter when it lands.** `land.mjs` already hands
  `claim.mjs review` the landing commit, and `review` already rewrites the ticket (answering a
  rejection); it also writes the commit's github.com URL into the frontmatter.
- **`G` (shift-g)** opens that URL, in the list and in the peek: `open <url>`. It acts only when the
  selected or open ticket has a link in its frontmatter; otherwise it does nothing, no message.

## Defaults (mine; say if not)
- The key is `commit:`, the full URL (`https://github.com/<owner>/<repo>/commit/<sha>`), owner and
  repo from `origin`'s URL, so kulakanban's tickets link to its own repo.
- A rejected ticket's fix, landed under its own slug or with `--answers`, replaces it: the link is
  the newest landing. Each `## Rejected` section's `Answered by` line keeps the older sha.
- Backfilled by hand (2026-12-04, the user) for every ticket then in Review, from `kanban/landed`.
  Older tickets (Done) have no link, so `G` does nothing on them.
