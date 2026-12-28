---
created: 2026-12-27
depends_on: rename-depends-on-to-after
---
# A ticket lists its children, and follows them across the board

A front matter field, `children: a, b`: the slugs of the tickets that are this one's execution
steps, or parents of steps themselves. The parent's card counts them, and the parent moves as they
do. In the same ticket, the board's `w` key becomes `z`.

After `rename-depends-on-to-after`: both change the same front matter code.

## Decisions (2026-12-27, the user)

- **The count:** a card with children ends with a bold `(x/y)`, after everything else, the `⎇`
  too. y is the tickets listed in `children`, x those of them in Done. `--print` ends the line
  with it too.
- **Direct children only.** A sub-parent counts as one, in x once it's in Done itself.
- **`x` highlights the children** on screen, in any column, as `w` does the tickets a ticket comes
  after: until the next key or mouse press, which does nothing else. A ticket with none says so.
- **`w` becomes `z`,** otherwise unchanged. `w` does nothing.
- **Into WIP:** when a child is in WIP, its parent moves to the bottom of WIP, unclaimed.
- **Into Done:** when every child is in Done, the parent moves to Done.
- **Won't Do:** a child moved to Won't Do is removed from its parent's `children`, so it's in
  neither count.
- **A finished child stays listed** (a landing clears its slug from `after`, not from `children`).
- **A listed slug with no ticket file** counts in y: a typo shows as a count that never fills.
- **Renaming a slug** (`s`) renames it in `children` too.
- **The bv board and its `--print` only.** The site boards don't show it.
- **`claim.mjs children <slug> <child>…`** adds to the field (left to me).

## Defaults, not discussed

- **A parent is never claimed:** `next` and `work` pass by a ticket with `children`, `claim` exits
  2 saying why, and a board's move into WIP leaves it unclaimed. Its work is its children's.
- **Up the tree:** a parent moved into WIP or Done moves its own parent by the same rules, in the
  same commit.
- **A parent already in WIP keeps its place,** and stays in WIP when its children leave it (to
  Review, or set aside) until they're all in Done.
- **From any column:** a parent moves into WIP from wherever it is, Done included (a child added
  later and started). One in Won't Do stays there.
- **A parent whose last child is removed** isn't moved to Done: it has none left to be done. When
  the child removed was the only one not in Done, the rest being there, it is.
- **A parent reaching Done** is done as a landed ticket is: its slug cleared from every `after`,
  its `blocked` and `assigned` cleared. It has no `commit:` and no line in `kanban/landed`, having
  no branch.

## Work

- **The rules as one function of the board's state,** not a hook on each move: given the lists and
  the `children` fields, what moves and what is removed, repeated until nothing changes. It runs
  in the commit of whatever moved a ticket, so a move and what follows from it are pushed together.
- **kanban/claim.mjs:** run it in every command that writes a list: `claim`, `next`, `release`,
  `block`, `after`, `review`, `landed`, `accepted`, and `children` itself. The refusal to claim a
  parent goes with `whyWaits`.
- **kanban/bv/:** run it on a drop, and on a move by `m`. Won't Do is reached by the board alone,
  so the removal matters here most. `TicketMeta` gets `children` in its read and its write
  (model/tickets.bv: `head` writes only the fields it has, so a board without it erases the field
  on a front matter edit). The count in `cardOf` and view/print.bv, bold without changing the
  card's measured width; `x` and `z` beside `link!`.
- **A line moved by hand** in `.kanban/lists/` runs nothing: the next command or drop settles it.
- **Docs:** `kanban/README.md` (keys, the field, the command), `.claude/commands/work.md` and
  `memory/workflow.md`, which both say a ticket is never in WIP unclaimed: a parent is.
- **Every station restarts its board after the landing,** before any ticket gets `children`: an
  older board erases the field.

## Tests

- `kanban/__tests__/claim.test.js`: a child claimed brings its parent to the bottom of WIP with no
  claim; the last child landed moves the parent to Done and clears it from another's `after`; a
  grandparent follows; a parent isn't claimed by `claim`, `next` or `work`.
- `kanban/bv/__tests__/`: the count on a card and in print, after the `⎇`; `x` and `z`; a child
  dropped in Won't Do gone from `children`; a drop into WIP or Done bringing the parent; `children`
  kept through a front matter edit and a slug's rename.

Done when: the above holds on the bv board and in the scripts, and `npm run test:board` is green.
