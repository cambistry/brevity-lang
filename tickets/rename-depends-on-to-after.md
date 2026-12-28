---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/commit/a599212e7ca647c4b51e9a115000ceafeb7ded9b
---
# Rename the ticket field `depends_on` to `after`

A ticket's front matter names the tickets it waits on landing as `depends_on: a, b`. The field
becomes `after: a, b`: this ticket comes after those (the user, 2026-12-27). What it means is
unchanged: a ticket with one isn't claimed, and each landing clears its own slug.

## Work

`git grep -i depend` over `kanban`, `site`, `.claude` and `memory` on `main` when starting is the
list (the words around the field too: see Decision). Where the field itself is, on 2026-12-27:

- **kanban/claim.mjs:** `depsOf`, `clearDependency`, `setDepends`, the comments.
- **kanban/bv/:** `TicketMeta`'s field, its read and its write (model/tickets.bv); the comments in
  `__main__.bv` and `view/print.bv`.
- **site/board-js/app.js:** `depsOf`, and the ticket page's front matter row.
- **site/board/board.bv:** its `depends_on:` line filter, on
  `t/the-brevity-board-polls-the-branch-and-keeps-a-local-copy` until that lands.
- **Tests:** `kanban/__tests__/claim.test.js`, `kanban/bv/__tests__/claims.test.js`,
  `kanban/bv/__tests__/print.test.js`, and any the Brevity board's branch brings.
- **Docs:** `kanban/README.md`, `.claude/commands/work.md`, `memory/workflow.md`.
- **The tickets on `kanban`:** the `depends_on:` line of every ticket that has one (six on
  2026-12-27), in one commit.

Dated notes stay as written. `depends_on` in a ticket's prose stays too.

## The switch

Code on `main` and tickets on `kanban` change separately, and a mismatch loses the wait silently:

- A script or board that doesn't know the field in the file takes the ticket for ready, and may
  claim it.
- A bv board drops it: `head` (model/tickets.bv) writes only the keys `TicketMeta` has, so a front
  matter edit (`b`, `a`) from an older board erases `after:`, and from a newer one `depends_on:`.

So the tickets are rewritten right after the landing, and every station pulls `main` and restarts
its board before working the queue again. No reading of both names: six tickets don't need it.
`~/code/kulakanban`'s copy of the scripts predates the field: nothing to do there.

## Decision (2026-12-27, the user)

The words around the field follow it:

- **The command:** `claim.mjs after <slug> <dep>… [--drop]`, for `depend`; its usage line, its
  commit message and its callers in the docs with it.
- **The board's print:** `!after`, for `!depends`.
- **What the scripts and board say:** `x comes after y, z`, for `x depends on y, z` (claim.mjs's
  `whyWaits`, the bv board's refused claim), and `w`'s `x comes after nothing`.

Names in the code (`Ticket.depends`, `dependsOf`, `setDepends`, …) weren't discussed. Default: they
follow too, so one word is used throughout.

Done when: `git grep depends_on` on `main` finds only dated notes, no ticket's front matter has it,
the command, the print and the messages say `after`, and `npm run test:board` is green.

## Done

On `t/rename-depends-on-to-after`:

- **The field:** `after: a, b` read and written by kanban/claim.mjs (`afterOf`, `clearAfter`,
  `setAfter`), the bv board (`TicketMeta.after`, `Ticket.after`, `afterOf`, `afters`,
  `afterStyled`), site/board-js/app.js (`afterOf`, its front matter row) and site/board/board.bv
  (`afterOf`).
- **The command:** `claim.mjs after <slug> <dep>… [--drop]`, its usage line, its commit message
  (`after: x comes after y z`).
- **The print:** `!after`.
- **The messages:** `x comes after y, z` (claim.mjs's refusal; the bv board's refused claim, `x
  comes after y: not claimed`); `w`'s `x comes after nothing`, and its line `what x comes after,
  on screen, in cyan: any key ends`.
- **Docs:** kanban/README.md, .claude/commands/work.md, memory/workflow.md.
- **Tests:** kanban/__tests__/claim.test.js and kanban/bv/__tests__/{claims,print,tickets}.test.js;
  `__tests__/browser/board_page.dom.test.js`'s fixture. `npm run test:board`: 324 passed;
  `board_page`: 4 passed. site/board-js/ has no test: `node --check` only.
- `git grep -i depend` on the branch, outside notes/: cargo's dependencies (print.test.js) and
  memory/ticket_worktrees.md's "a clear base dependency" (ordinary prose, no field named).

### Probed

| | `main` | branch |
|---|---|---|
| `claim.mjs after x z`, then `claim x` | unknown command | refused, `x comes after z` |
| a landing of `z` | `depends_on` cleared | `after` cleared |
| print of a ticket waiting | `!depends` | `!after` |
| the Brevity board, a ticket `after: a` | no `!` | `!` (dom test) |

## Landing (the switch)

Right after `land.mjs` lands this, before any station works the queue: the tickets on `kanban`
rewritten in one commit, front matter only (10 on 2026-12-28; a body's `depends_on` stays), in
`.kanban`:

```
node -e 'const fs=require("fs");for(const f of fs.readdirSync("tickets")){const p="tickets/"+f,t=fs.readFileSync(p,"utf8");if(!t.startsWith("---\n"))continue;const e=t.indexOf("\n---\n",4);if(e<0)continue;const h=t.slice(0,e).replace(/^depends_on:/m,"after:");if(h!==t.slice(0,e)){fs.writeFileSync(p,h+t.slice(e));console.log(p)}}'
```

then each file it names staged by name, committed `after: depends_on renamed`, and pushed. Then
every station pulls `main` and restarts its board.


## Note from review (2026-12-28)

Landing: `site/board/board.bv` conflicts with `the-brevity-board-s-copy-outgrows-localstorage`
(accepted ahead of this): `afterOf` beside its `shortOf`/`shortest`, and the `Card` comment beside
its `shade` field. Resolve keeping both. Also `kanban/README.md:77`, the `w` key: "one that
depends on none says so" becomes "one that comes after none says so".
