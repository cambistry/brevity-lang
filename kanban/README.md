# Kanban

Tickets are `<slug>.md` files on the `kanban` branch, in `.kanban/tickets/`, open and finished alike (see Board). `main` records only which tickets' work landed: `kanban/landed`.

```
---
created: 2026-11-24
---
# Title

Description: the problem, the expected behaviour, and pointers
(tests, notes/, source files).
```

A ticket whose branch is on origin holds `branch: t/<slug>` in its front matter, from the moment work on it begins (`kanban/claim.mjs begin`, which pushes the branch) until it lands, or its branch is dropped: written by `begin`, by a ticket set aside with its work (`block`, `after`) and by `kanban/claim.mjs review` as `kanban/review.mjs` pushes it, each only when origin has the branch, so a child, whose work is on its parent's branch, has none. A landed ticket holds `commit:`, its landing commit's page on github.com (`https://github.com/<owner>/<repo>/commit/<sha>`, owner and repository `origin`'s), written by `kanban/claim.mjs landed` as `kanban/land.mjs` lands it, which takes out its `branch:`. A rejected ticket reopened holds both. A later review or landing of it, under its own slug or with `--answers`, replaces them.

### Bugs and features

A **bug** is behaviour that is wrong: silent acceptance, a wrong reply, a crash, a leaked internal name, a misleading error, a form one target handles and another fails. A clean refusal of something designed but unbuilt ("not supported yet") is a feature, not a bug.

- A bug's title starts with `Fix:` and states the problem (`Fix: \`over\` accepts an Integer as the list`) or the fix with "should" (`Fix: a typed local should refuse an unrelated class`).
- Other titles keep their prefix (`Investigate:`, `Design:`, `Explore:`, `Q:`). A title must not read as a description of current behaviour when it names a desire: `A type should be able to extend a type`, not `A type extends a type`. Nor does a bug's title state what should be: `Fix: rust refuses X`, not `Rust: X compiles`.

Every sentence in a body is labelled as either current state or desired state:

- Bugs: `Problem:` (what happens today) and `Expect:` (what should happen).
- Features: `Today:` (what exists or happens now) and `Expect:` (what should exist).
- A label heads its paragraph or list and covers all of it. Context, repros, pointers and task lists (`Decide:`, `Find:`, `Done when:`) may stand unlabelled, as long as they don't make a claim about what happens or should happen.
- Behaviour not decided is `Expect: not decided.`, the options under `Decide:`. An example that shows a wrong result says so (`replies 1; expect 2`).

```
# Fix: `over` accepts an Integer as the list

Problem: both compile, with no form behind them:

    (code)

Expect: a non-list fails where it's met.
```

A ticket's column comes only from the lists on the `kanban` branch (see Board). Filing, editing and moving a ticket are commits there; none touches `main`.

`kanban/landed` on `main` holds one slug per line: the tickets whose work has landed. A ticket's slug goes at the bottom in the commit its work lands in, so `git log -S <slug> -- kanban/landed` finds that commit. An Accepted ticket has one once it lands, and Done tickets have one; Review and Won't Do ones don't (their work hasn't landed, or won't). A ticket landed before Review stayed on its branch keeps its line if it is rejected later, and the fix's landing commit doesn't add it again. Two branches that each append a line would conflict when the second rebases, so `.gitattributes` merges the file as a union.

Columns, in board order (from `.kanban/columns`): `*` (Inbox), `plan`, `hopper`, `exterminate`, `todo`, `queued` (the work queue, in order), `active` (named WIP), `rejected` (rejected from Review), `review`, `accepted`, `done`, `someday`, `nope`.

## Board

Tickets, columns and the order within them live on the `kanban` branch, checked out as a gitignored worktree at `.kanban/`. It holds `tickets/<slug>.md`, `lists/<status>`, one slug per line, and `columns`, the columns in board order, each a status and its name. The app is on `main`. That branch shares no history with `main`, so ticket churn never appears in `main`'s log.

Setup, on a new workstation or one out of step, from the main checkout:

```
npm run board:setup
```

It fetches, brings `main` up to `origin/main` (fast-forward), makes `.kanban` (the `kanban` branch's worktree, tracking `origin/kanban`) if it's missing, and brings it up to `origin/kanban`, rebasing this station's own commits. It never discards work: uncommitted changes in the way, a checkout off `main`, or a conflicting rebase stops it with what to do. It ends with this station's name and handle. Run it any time; an open board shows the result once restarted.

(Before the branch is on origin, the first machine creates it with `git worktree add --orphan -b kanban .kanban`.)

Run `npm run board`: the board over this checkout's `.kanban`. Any board runs from the same app, one process a board, by naming its folder first: `node wire/wire.mjs run kanban/bv <board> [--print [status…] | --watch [status…]]`, a relative folder read from where it's run. A board syncs with `origin`'s `kanban`, or with what its `<board>/.config.yml` names:

```
remote: origin   # the remote it pulls from and pushes to
branch: kanban   # the branch there
```

It is YAML's flat mapping, read by the board itself: a `key: value` a line, the value quoted or not, comments and blank lines skipped. A line of another shape stops the sync, and the board says which.

- Arrows move the cursor; up/down wrap around a column, left/right wrap from the last column to the first and back, carrying a card too; Home/End (or `[`/`]`) and PgUp/PgDn jump. `{`/`}` go to the leftmost and rightmost columns, carrying a card too (to the rightmost it can be filed in).
- Columns are 40–50 characters wide, as many as fit (two hold, narrower, down to a 45-wide screen), refitting on resize; moving past the edge scrolls them (`‹`/`›` mark hidden ones). A column's header shows its count; the cursor's column shows the position too, as `Inbox 3 / 16`.
- Enter shows the ticket, with its column as status and its front matter's lines as written above the body, but `created`, whose date is beside the column, and `after` and `children`, which head the body as lists, each ticket on a line of its own with its column after it, in the board's order, by column then place (`children` with its `(x/y)`); up and down scroll it a line, left and right (or PgUp/PgDn) a page; `j` `k` walk to the ticket below and above, `h` `l` to the neighbouring columns; `d` deletes it (after a y/n confirm) and shows the card now in its place, or the column's last; Enter or Esc returns.
- The board opens in split mode: the board in the top three quarters, the selected ticket's title, date, file name and body (cut to fit) below. `f` toggles between it and the full board. Everything else works as usual.
- `/` filters: as you type, the board shows only tickets whose title or slug contains every word typed, in any order, ignoring case, and counts only those. Space separates words (`set view`), and arrows still move. Enter or `/` keeps the filter and returns to the board's keys, where space grabs again; Esc clears it, there or later. The cursor stays on its ticket while it matches, and moves to the nearest column with a match when its own has none. Under a filter a carried card passes one shown card per step and lands beside it among all of the column's cards. `n` clears the filter.
- Space grabs a card; arrows carry it within or across columns; space or Enter drops it, Esc cancels.
- `m` moves a card by its column's key: the first capital letter of the column's name (`J` in `reJected`), else its first letter, typed in either case. The card goes to the top of the first column, left to right, with that key; the same key again goes on to the next one with it, and from the last back to the first. Backspace or Esc puts it back where it was; Enter or space drops it there.
- `j` jumps to a column by its key, as `m` picks one: the cursor goes to the column's first card. When only that column has the key, the jump ends there. When more do, the same key again goes on to the next, Enter or space stays, and Esc or backspace goes back to where it was. With a card carried, `j` takes it as `m` does: it goes to the top of the column named, Enter or space drops it there, Esc cancels the carry.
- `e` edits the ticket body (front-matter stays out of the editor) in `$VISUAL`/`$EDITOR`, `d` deletes the selected ticket (after a y/n confirm), `s` renames its file: the slug its title gives is offered, edited on the status line (what's typed is made a slug as a title is), and enter writes the new slug for the old in its lists, its claim and every ticket that names it (an `after` too), as a word of its own; a slug that has gone beyond `kanban` (a `t/<slug>` branch here or on origin, a line of `main`'s `kanban/landed`) stays, and a slug another ticket has is refused, `b` blocks the selected ticket (`blocked: design`), then pauses it (`blocked: paused`), then neither, `z` highlights in cyan the cards on screen the selected ticket comes after, in any column, until the next key or mouse press, which does nothing else (one that comes after none says so), `x` its children the same way (one with none says so), and with either, a column's header ends with how many of its cards are highlighted, scrolled out of view or not, in the same cyan, `p` makes it a parent, an empty `children:` line in its front matter, or takes the line out (after a y/n confirm when it lists any) (in the ticket view too), `u` puts it under a parent, chosen with the arrows from a list over the lower half of the screen (enter adds, esc doesn't): every ticket with a `children:` line, even an empty one, but those in Done or Won't Do and those under it; on a ticket that has a parent it takes it out instead (after a y/n confirm) (in the ticket view too), `a` assigns it to a station (not in WIP, where its claim says who works it), chosen from those known with the arrows (enter assigns, esc doesn't), or unassigns an assigned one (after a y/n confirm), `n` creates a ticket at the top of the current column, `g` opens its work on github.com: its `branch:` compared with `main` (`https://github.com/<owner>/<repo>/compare/main...t/<slug>`, owner and repository those of the checkout's `origin`), else its landing `commit:` (a ticket with neither does nothing; in the ticket view too), `r` reloads, `q` quits.

Each change the board makes (a drop, a new, edited or deleted ticket) commits `lists/` and `tickets/` on `kanban` and pushes them. While open, the board fetches every 15 s (`KANBAN_POLL` seconds) and rebases onto other machines' changes. An edit in `.kanban` not yet committed (an agent's, a hand edit) is carried over the rebase in git's autostash. One that comes back conflicting is settled: a list card by card, origin's list with the edit made again over it (the cards it took out stay out, each it put in goes after the card it followed); any other file as origin has it, the edit left in the stash, which the board's message names (`sync: origin's kept, this edit in git stash <id>: <paths>`). A `.kanban` left with paths unmerged is never rebased over: the board says so (`sync: unmerged in .kanban: …`) until they're resolved. The lists decide the columns, and a drop moves no file: a move shows on other machines as soon as `kanban` syncs. A list line whose ticket file isn't here yet shows as a card that says so, and keeps its place. The board watches `tickets/` and `lists/`. Inbox (status `inbox`) is the tickets no other list holds, newest first by their `created` date, then any card its list names that has no ticket file: a ticket filed in no list is in Inbox, so filing one there takes no list line. The columns file names it with `*` in place of a status (`*  Inbox`); when the file doesn't name it, it shows at the far right while it holds a card. A card dropped into Inbox leaves every list, and its place there is its date's: a card carried into it takes that row as it arrives, and one carried in it doesn't move up or down (the arrows, page keys, home and end say "Inbox is ordered by date"); only left and right carry it, by keys or by the mouse. A list line written as a path (`kanban/tickets/<slug>.md`, `kanban/finished/<slug>.md`) reads as its slug and is written back as one.

- A card moved from Review to reJected asks `Rejected because:` on the status line. Enter appends the reason to the ticket as a dated `## Rejected` section, committed and pushed with it; Esc skips it. The move stands either way. A longer reason, or a note on any ticket, is written with `e`.

`npm run board -- --print [status…]` prints the board as text; a ticket with a rejection no fix has answered ends `!rejected`, and one that waits `!blocked`, `!paused` or `!after`.

`npm run profile:bv -- [--load <n>] [--keys <n>]` measures the bv board (`kanban/bv`) over a copy of `.kanban`: its startup, then each kind of key's time to paint (median, 90th percentile, slowest), CPU, bytes written and messages, and where the keys' CPU goes, by kind of work and by function. `--load` runs n busy processes beside it, as a test run does. Compare runs on one machine under the same `--load`; the baseline is in the `profile-the-bv-board` ticket.

## Stations working the queue together

Several workstations (stations) can work the queue at once. Each claims a ticket before working it, landing it or refreshing it, so no two take the same one, and only one lands at a time.

**The work order.** Between tickets, never in the middle of one (a station waiting on a ticket's tests has none to spare for another), a station takes, one ticket a pass: the top Accepted ticket to land, while no other station lands; the first ticket in Review behind `main` that no other station refreshes, only while nothing is Accepted (a landing moves `main`, and every ticket in Review is behind it again); its own ticket in WIP; the top of Queued that waits on nothing and isn't assigned to another station. `claim.mjs work` says which.

**Blocked, paused and waiting** are in a ticket's front matter, not columns. `blocked: design` says it needs the user's input, `blocked: paused` that it's set aside by a process choice or the user's word; its body says on what. `after: a, b` names the tickets it comes after (waits on landing), and each landing (`claim.mjs landed`) clears its own slug from every ticket, the rest kept. A ticket can be both. Its tag says why it's blocked, its `blocked` as written and in red (`[design]`, `[pro3: paused]`), and a ticket that comes after others has a bold `!` for its bullet; in Queued, the `!` is red while one of them is neither in WIP, Review or Accepted nor above it in Queued, so won't land before it's reached. WIP holds only the tickets being worked, so a ticket in WIP that waits is set aside: to the top of Queued, its claim released, its assignment kept; from there it can be moved anywhere. One that waits isn't claimed (`claim.mjs claim` exits 2, a board's move into WIP leaves it unclaimed) and `next` and `work` pass it by. `claim.mjs block <slug> [design|paused] [--drop]` and `unblock <slug>` set and clear `blocked`, `after <slug> <dep>… [--drop]` adds to `after`, and `b` on the board cycles `blocked`. Set aside by the scripts, on the station whose `.worktrees/<slug>` holds its branch: a branch with commits beyond `main` is pushed to origin, named in its `branch:` and its worktree kept; one with none, or `--drop`, is removed with its worktree, here and on origin, and its `branch:` goes; work not committed there stops it. A ticket readied for Review or landed is no longer blocked.

**Children** are in a ticket's front matter too: `children: a, b` names the tickets that are its execution steps, or parents of steps themselves. Its card's title is in italics, and the card ends with a bold `(x/y)`, after everything else, the `⎇` too, and so does its `--print` line: y the tickets listed, a slug with no ticket file among them (a typo shows as a count that never fills), x those of them in Done; a child that is a parent counts once, in x once it's in Done itself. A child's card ends with `⤴`, after its count when it has one, and so does its title in the ticket view, wherever its parent is; `--print` leaves it out. A parent follows its children: when one is in WIP, the parent moves to the bottom of WIP, from any column but Won't Do (Done included), unclaimed; one already there keeps its place, and stays while they leave it, until all of them are in Done, when it moves to the top of Done, done as a landed ticket is (its `blocked` and `assigned` cleared, its slug out of every `after`; it has no `commit:` and no line in `kanban/landed`, having no branch). A child moved to Won't Do is out of its parent's `children`; the rest all in Done, the parent moves there; none left, it stays. A finished child stays listed. A `children:` line with nothing after it is a parent with no children yet, its count `(0/0)`: `p` on the board makes one, and `u` offers it; one whose last child leaves keeps the line. A ticket should have one parent, which nothing checks. A parent that moves moves its own parent the same way. A parent is never claimed: its work is its children's (`claim.mjs claim` exits 2, `next` and `work` pass it by, a board's move into WIP leaves it unclaimed): so a parent is the one ticket in WIP with no claim. These rules run in the commit of whatever moved a ticket: each `claim.mjs` command that writes a list, and the board's drops and `m` moves. A line moved by hand in `lists/` runs nothing: the next command or drop settles it. `claim.mjs children <slug> <child>…` adds to the field; renaming a slug (`s`) renames it there too.

**Assigned** is in a ticket's front matter too: `assigned: <station>` makes a ticket, in any column, that station's to claim, set from any station. It stays in every column until the ticket moves into Accepted (on the board, or at its landing), which clears it. No other station claims it (`claim.mjs claim` exits 2, a board's move into WIP leaves it unclaimed), and `next` and `work` pass it by; a claim works as ever without one. Its card shows the station's handle, as a claim's would, until it's claimed. `claim.mjs assign <slug> <station>` sets it, by a station's full name or handle, and `assign <slug> -` clears it. The stations known are those in `stations` on the `kanban` branch, one full name a line, where each station names itself as it claims, and those claiming.

**A claim** is `claims/<slug>` on the `kanban` branch: the station's name, when it claimed the ticket, and its last activity; a claim to land the ticket or refresh it says so, `work: land` or `work: refresh`. A claim holds while its ticket is in WIP, a landing claim in Accepted too, and a refresh claim in Review too; anywhere else it is void, and the next claim releases it. A landing claim on any Accepted ticket holds the one landing slot. A landing moves `main`, so it drops every refresh claim, any station's, and no refresh is claimed while it holds; a refresh checks its claim before its tests and before its push, and stops, pushing nothing, when it has been dropped. A landing or refresh claim with no activity for 30 minutes is taken over by the next station to claim in its place. A landing or refresh claim is read back from origin after its push, before the work starts: one not there as pushed (a board app wrote older claims over it) is made again; of two landing claims there at once, the one claimed first (its `since`, then its station's name) lands, and the other gives way, its claim removed. A landing or refresh claim is read back from origin after its push, before the work starts: one not there as pushed (a board app wrote older claims over it) is made again; of two landing claims there at once, the one claimed first (its `since`, then its station's name) lands, and the other gives way, its claim removed. A station's name is `git config kanban.station`, else `BREVITY_STATION`, else the machine's own name: on macOS its `LocalHostName` (`scutil --get LocalHostName`), which no network changes, elsewhere its hostname without the domain. `npm run board:setup` writes the name to `kanban.station` when it's unset, so it's fixed once. An agent session's claim says so.

```
node kanban/claim.mjs next             claim the top Queued ticket no one claims; prints its slug
node kanban/claim.mjs claim <slug>     claim a ticket, moving it to the bottom of WIP (`active`)
node kanban/claim.mjs land <slug>      claim an Accepted ticket to land it: the one landing slot
node kanban/claim.mjs refresh <slug>   claim a ticket in Review to refresh it
node kanban/claim.mjs work             say what this station does next: land, refresh, resume
                                       or queued, and the ticket
node kanban/claim.mjs touch <slug>     record activity on this station's claim
node kanban/claim.mjs begin <slug>     its branch, t/<slug>, in .worktrees/<slug> (as it is, else
                                       origin's, else from main), pushed, and named in its
                                       `branch:`; prints the worktree's path
node kanban/claim.mjs release <slug>   remove this station's claim
node kanban/claim.mjs review <slug> [--answers <slug>…]
                                       move a ticket to Review, its claim removed
node kanban/claim.mjs landed <slug> --commit <c> [--answers <slug>…]
                                       note an Accepted ticket's landing: its commit's link
                                       in its front matter, its rejection answered,
                                       and it moved to Done
node kanban/claim.mjs accepted         move the Accepted tickets already on main to Done,
                                       and print those to land
node kanban/claim.mjs children <slug> <child>…
                                       the tickets that are its steps, added to its `children`
node kanban/claim.mjs list             print the claims
```

Each pulls first and pushes after, and the push decides every race: a station whose push is refused pulls and tries again, and finding another's claim by then, gives the ticket up (`next` goes on to the next one).

**On the board,** a claimed card has its claimant's handle after its title, in its station's colour, in dim brackets (`[pro3]`), in any column; an assigned card no one claims shows its station's the same way. A handle is the name shortened (domain, an owner's possessive and the product line dropped), only as long as it takes to tell apart the stations with claims on the board; stations that still read alike are numbered, `pro3`, `pro3(1)`. A station is one claimant, whether a claim came from its board or an agent's session there. This station's claims are bold, with `* ` for their bullet. A ticket in Review or Accepted whose branch on origin holds `main` (it needs no rebase) has a white `✓ ` for its bullet, and one in Done a green `✓ `; the board fetches origin's `main` and ticket branches with each sync and poll. A card with work kept on it ends in `⎇` (green for a worktree here, yellow for a branch alone), then its branch's state, computed from git, never a flag: `↑` when the branch here has commits origin's hasn't (or origin has none), a red `✗` when a trial merge with origin's `main` conflicts (`git merge-tree --write-tree`, git 2.38 or later; a trial that fails is said on the status line, never read as clean). Moving a card into WIP (the `active` status) on the board claims it for this station (unless another holds it), and moving it out drops its claim, whoever holds it; the claim goes with the lists' commit. A claim with no activity for `KANBAN_STALE_HOURS` (default 4) is dim and shows its age; only the user releases one, by moving its card out of WIP. The split pane and the ticket view say who claimed it and when, and `--print` adds the handle.

**Review, then landing.** Work in Review stays on its branch; it lands on `main` once the user moves it to Accepted, the one move in the flow that is the user's. Each step runs from the main checkout.

```
node kanban/review.mjs <slug> [--test "<command>"] [--answers <slug>…]
node kanban/refresh.mjs [<slug>] [--test "<command>"]
node kanban/land.mjs <slug> --message <file> [--test "<command>"] [--answers <slug>…]
node kanban/claim.mjs accepted
```

Each runs the test command (default `npm run test`, the full suite) in the branch's worktree, or only a component's tests when all the branch changes on `main` is in that component and in paths no test reads: a branch changing only `kanban/` runs `npm run test:board` alone, and one changing only what no test reads runs nothing. `main`'s own commits passed their tests before they landed, so what the branch changes is what needs testing again. (The compiler's tests read `wire/`, so `wire/` is no component.)

`review.mjs` rebases `t/<slug>` onto `origin/main` (fetched; `main` here is brought up to it when it can be, never required), runs the tests in `.worktrees/<slug>`, pushes the branch to origin so it can be reviewed, and moves the ticket to Review, its claim removed; a fix filed as its own ticket names the rejected one with `--answers <slug>`, which goes back to Review with it. The worktree stays. A branch that doesn't rebase cleanly is left mid-rebase in its worktree, the files in conflict named, to resolve, `git rebase --continue` and run again; that, or a failing run, stops it, nothing pushed.

`refresh.mjs` brings one ticket in Review up to `main`, from any station: a ticket in Review belongs to none. With no slug it takes the first whose branch on origin doesn't hold `main` and that no other station refreshes, and claims it to refresh it. The branch is taken as origin has it, in its worktree or in one made for it, rebased, retested (unless what `main` gained touches no more than `kanban/landed`, `notes/`, `memory/` and top-level `*.md`) and pushed again, and the claim released. Its tests are lighter than the full suite, which landing runs: the front project and the js project as a smoke test; the erlang, rust and browser projects whole when the branch changes their own code, or else the shared test files it changes (a `*.front.test.js` is front's alone); wire's when it changes `wire/` or its tests; the board's when it changes `kanban/` (alone when that's all). `--test` names other tests. A conflict (left mid-rebase, as `review.mjs`'s is) or a failing run keeps the claim and the worktree: settle it there and run `refresh.mjs <slug>` again, which goes on from the worktree. It exits 1 on a conflict or a failing run, and 2 when another station refreshes the ticket named.

`land.mjs` lands an Accepted ticket (`claim.mjs accepted` lists those to land, and moves to Done each already on `main`: a landing commit in its front matter and no branch on origin), from its worktree or, from another station, from its branch on origin. It takes the branch as origin has it, over a stale one here (the user or another station may have pushed to it), unless it resumes its own landing, its conflicts settled here; a branch here with commits origin's hasn't stops it, dropping neither. It rebases the branch onto `origin/main`, fetched, in its worktree, and runs the test command on the rebased branch. Green, it squashes the branch onto the commit it was rebased on with the slug appended to `kanban/landed`, and pushes that as origin's `main`; the main checkout's `main` is brought up to it when it can be. A red run lands nothing. A rebase that conflicts stops, left mid-rebase: resolve the conflicts in the worktree, `git rebase --continue`, and land it again. A push refused because another station landed first goes round again (rebase, test, squash); the tests rerun then only when what `main` gained touches more than the paths above. Then the branch goes, here and on origin, and the worktree with it. The ticket moves to Done, its landing commit noted in it, and a rejection it holds is answered: `Answered by <commit> (<slug>).` closes its open `## Rejected` section, as it does each ticket it `--answers`. It never touches uncommitted edits in the main checkout, and they never stop it: where they overlap what landed, `main` there stays behind, and it says so.

**One station lands at a time.** Before it rebases, `land.mjs` claims the ticket to land it, the one landing slot, so no station runs the suite twice for one landing. A station that finds another's landing claim lands nothing (exit 2) and goes on to other work. A conflict or a red run keeps the claim, for the station to settle the branch and land it again (each try records activity on it); landing notes it and removes it. A landing claim quiet 30 minutes, from a station gone quiet, is taken over.
