---
created: 2026-12-28
depends_on: tickets-cite-opre-paths-renamed-to-plover, tickets-cite-plover-paths-renamed-to-wire
---
# A ticket should be claimed, and readied, only with the notes it cites

Today: a ticket can cite a note that was never committed: it exists on the machine it was written
on, and whoever claims or reviews the ticket elsewhere doesn't have the design
(`the-js-codegen-sends-every-call-by-its-to` cited notes/wire-addresses-and-tags-2026-12-27.md while
it was on no branch). memory/workflow.md has the rule that a cited note is committed and pushed
before the ticket is; this is the check behind it.

## Decision (2026-12-28, the user)

Expect: `claim.mjs claim` and `claim.mjs review` stop when the ticket cites a note
(`notes/<name>.md`, in its body) that is neither on `origin/main` nor on the ticket's own branch,
naming each one. `notes/` stays on `main`, not on an orphan branch.

## Defaults, not discussed

Expect:

- **The error says where the note is,** when it can: uncommitted in this checkout, or on another
  ticket's branch on origin (that ticket lands first, so this one waits on it).
- **`next` and `work`** pass such a ticket by, saying so on stderr: never silently.
- **The board's move into WIP** isn't checked.
- **origin is fetched first,** as `behindMain` does. With no origin, the check is against `main`.
- **A note the ticket is to write** is cited before it exists: `claim` takes a flag that lets it
  through. `review` has none: by then it's on the branch.

## Work

- The check in `kanban/claim.mjs`, beside `whyWaits`; `kanban/review.mjs` readies through it, so
  stops before it moves the ticket.
- Tests in `kanban/__tests__/claim.test.js`: a note on main, on the ticket's branch, uncommitted,
  and on another ticket's branch; `next` passing one by.
- `kanban/README.md` and `.claude/commands/work.md`.
- **The citations missing now.** On 2026-12-28, 23 in the open tickets outside Inbox name a note
  not on `origin/main`:
  - 16 by an `opre-` or `plover-` name, each on `main` as `wire-…`: the two tickets this depends on.
  - `notes/constructor-star-prefix-2026-11-25.md`
    (`spelled-out-constructor-returns-an-actor-literal`), replaced by
    `notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md`: cite that.
  - Three on a ticket's branch on origin:
    `an-actor-literal-is-a-value-anywhere-2026-12-22` (on
    `t/an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse`,
    cited by that ticket and three more), `closures-per-construction-2026-12-20` (on
    `t/closures-from-one-site-share-their-captures`) and `split-declarations-2026-12-17` (on
    `t/a-split-declaration-skips-its-type-and-order-checks`). A ticket citing its own branch's is
    right as it is; the three others wait on that branch's ticket.
  - Inbox wasn't counted: check it too.

Done when: both commands stop as above, no open ticket's citation is missing without its reason,
and `npm run test:board` is green.
