---
created: 2026-12-04
---
# The bv board opens a landed ticket's commit on GitHub

Reviewing a backlog means getting from a card in Review to its commit; today that's a hunt
through GitHub Desktop's history. One key, in the list and in the peek, should open it.

- **Finding the commit:** `land.mjs` appends the slug to `kanban/landed` in the landing commit,
  so `git log -G'^<slug>$' --format=%H -1 main -- kanban/landed` names it (about 0.2 s).
- **Opening it:** `open https://github.com/<owner>/<repo>/commit/<sha>`, the owner and repo read
  from `origin`'s URL (this checkout: `cambistry/brevity-lang`; kulakanban's own).
- **Key:** `g` (free; `o` is too). A card that hasn't landed says so on the message line.

To decide:
- A rejected ticket's fix lands without a second `kanban/landed` line, so `-G` finds the first
  landing only. Open the newest commit that mentions the slug in its message, or offer both?
- GitHub Desktop: no documented link opens a commit. `x-github-client://openRepo/<url>?branch=`
  opens only a repo and branch. Copying the short sha to the clipboard as well (as `c` copies a
  title) might help find it there.
