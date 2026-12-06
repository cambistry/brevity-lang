---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/work-order-lands-then-refreshes-then-works
---
# The work order: land one, refresh one, then work

The user, 2026-12-06. Landing and refreshing go from last resorts to first duties, one ticket at
a time. Stacked on `tickets-are-released-by-a-workstation-when-put-in-review` (a claim holds only
in Active and Blocked), which this extends.

## Order

Checked between tickets, never mid-ticket: a station waiting on a WIP ticket's tests has no test
bandwidth for another (one test process at a time).

1. **Land one Accepted ticket:** claim the top one; rebase it locally on its branch, resolve
   conflicts, run the full suite (`npm run test:board` when the branch changes only `kanban/`),
   repeat as needed; squash onto `main` and push. Start over if the squash or push fails.
2. **Refresh one Review ticket behind `main`:** claim the first; rebase onto `main`, resolve
   conflicts, run the lighter tests (below), repeat as needed; push its branch; release.
3. **Resume this station's Active ticket.**
4. **Unblock one of this station's Blocked tickets** whose blocker has resolved (its questions
   answered on the ticket, the tickets it waited on landed), if this station has nothing in WIP:
   move it to Active and resume.
5. **Take the top of Queued.**

One ticket per pass, then the order again from the top.

## Claims

- The same claim files and tags as Active (`.kanban/claims/<slug>`), the board showing them.
- A claim holds in Active and Blocked, and in Accepted and Review while a station lands or
  refreshes the ticket. A claim on a ticket elsewhere is void, as now.
- **One landing at a time:** a claim on any Accepted ticket holds the one landing slot. No other
  station claims an Accepted ticket while it holds. A landing claim quiet 30 minutes may be taken
  over by another station (forced out of the slot). This replaces the landing lease.
- A refresh claim is per ticket: stations refresh different tickets in parallel.

## Tests on a refresh

Not the full suite: the test files the branch changes, and `npm run test:js` as a smoke test;
`test:erlang` / `test:rust` too when the branch changes `src/codegen/erlang/` /
`src/codegen/rust/`; `npm run test:board` alone when it changes only `kanban/`. Landing still
runs the full suite, so nothing reaches `main` untested. `review.mjs` (readying one's own ticket)
keeps the full suite.

## Want

- `claim.mjs`: holding lists per the above; the landing slot (one claimed Accepted ticket, a
  30-minute takeover); `next` following the order, or a `work` command that says what to do next.
- `land.mjs`: the claim in place of the lease; one ticket.
- `refresh.mjs`: one ticket per run, claimed and released; the test choice above.
- `memory/workflow.md`, `memory/ticket_worktrees.md`: the order, the claims, the tests.
- Tests of the slot (a second lander refused; a stale one taken over) and of the refresh's choice
  of tests.
