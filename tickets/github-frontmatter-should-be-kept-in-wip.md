---
created: 2026-12-30
commit: https://github.com/cambistry/brevity-lang/compare/main...t/github-frontmatter-should-be-kept-in-wip
---
# github frontmatter should appear whenever there is an origin branch

Noting that the commit link isn't always appearing even when a ticket has the branch icon and is in WIP.

More basically, let's simplify the scheme. Currently:

commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-value-reaches-the-function-it-names

But that is a lot of redundant info. Instead I suggest:

branch: t/a-function-value-reaches-the-function-it-names

A branch should be created immediately on origin when work begins, so the presence of the `branch` key immediately tells you whether or not to enable the `g` keystroke.

The second key give a simple way to know whether to enable the `g` key functionality, which only goes away when the branch is removed from origin when landing. The `g` keystroke expands the branch to the full link `https://github.com/cambistry/brevity-lang/compare/main...t/a-function-value-reaches-the-function-it-names`


## Done (2026-12-30)

- `branch: t/<slug>` in the front matter while the ticket's branch is on origin, in place of
  `commit: …/compare/main...t/<slug>`. Written by `claim.mjs begin <slug>` (new: the ticket's
  worktree on `t/<slug>`, as it is, else origin's, else from `main`, `node_modules` linked, the
  branch pushed), by a ticket set aside with its work (`block`, `after`) and by `review`, each
  only when origin has the branch: a child, on its parent's branch, gets none, so parent.md's
  hand-removal step is gone. Set aside with no work, the branch goes on origin too, and its
  `branch:` with it. Landing (`landed`) writes the landing `commit:` and takes out `branch:`.
  A `commit:` comparing a branch is replaced by `branch:` when the branch is next named.
- The board: `Ticket` and `TicketMeta` carry `branch` (kanban/bv/model/tickets.bv); `g` opens
  `https://github.com/<owner>/<repo>/compare/main...<branch>` while there's a branch, the
  repository read from the checkout's `remote.origin.url` as claim.mjs reads it, else the
  landing `commit:`. An old compare `commit:` still opens as written.
- work.md's worktree step is `claim.mjs begin`; README, work.md and parent.md updated.
- Default taken: a landed ticket's `g` still opens its landing commit (the ticket's "goes away
  when the branch is removed" read as the branch's link going); a reopened ticket holds both,
  and `g` opens the branch.

### Probed

| Case | Result |
|---|---|
| `begin` from `main`: worktree on `t/x`, pushed, `branch: t/x`; `begin` again | pass (claim.test.js) |
| `begin` on another station: origin's branch, its tip | pass |
| begun, set aside with no work: gone on origin, `branch:` gone | pass |
| `review` with the branch on origin; with none (a child) | `branch: t/x`; nothing |
| an old compare `commit:` | replaced by `branch:` |
| a landing commit beside a branch (reopened) | both kept |
| `landed` | `commit:` written, `branch:` out |
| board `g`: branch and commit | compare page (view.test.js) |
| board `g`: commit only; none | commit page; nothing |
| `--print` over the real board | builds and prints |
| board suite | 350 passed |

Found on the way: `held!` (kanban/bv/__main__.bv) first called a function reading the `repo`
cell between its list appends, and a paint ran `afterOf` between them, finding `afters` a slot
short (`as Text: got null`). A call reading a cell yields mid-writer; the board now holds the
raw fields and composes the link on read.
