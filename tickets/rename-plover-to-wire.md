---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/commit/e4d6b79347ce497a944c78a5d6e16b651d2445a4
---
# Rename Plover to Wire

The user, 2026-12-23: the protocol is **Wire**, "Wire Is Routed Envelopes", in title case. In
lowercase identifiers and paths it is `wire`. Brevity is a tool for speaking Wire, not the
protocol's owner. "The wire" in prose has always meant the same thing as Plover, so the existing
`wire` vocabulary (`wireLabel`, `wire_json.js`, `runtime/wire.js`, "on the wire") stays as it is
and now names the protocol.

The last rename is the model: `rename-opre-host-and-other-opre-references-and-files-to`
(c2f976aed, 316 files), and its follow-up `tickets-cite-opre-paths-renamed-to-plover`.

## Want

- Every `plover` / `Plover` / `PLOVER` becomes `wire` / `Wire` / `Wire`, case-sensitively, in
  every path and text: today 1,295 occurrences in 277 files, and 141 paths. The name is never in all caps
  (the user, 2026-12-23): `docs/PLOVER.md` becomes `docs/Wire.md`. The exception is a code
  constant, whose case is the code's convention, not the name's: `PLOVER_TRACE_MAX` and
  `PLOVER_TOKENS_PREAMBLE` become `WIRE_TRACE_MAX` and `WIRE_TOKENS_PREAMBLE`.
  - **The host:** `plover/` → `wire/`, `plover.mjs` → `wire.mjs`, `plover.json` → `wire.json`,
    its README.
  - **The host's CLI and bin are `wire`:** `wire build kanban/bv`, `wire run kanban/bv`. This is a
    default taken in chat (2026-12-23, "`wire`, like `go` or `deno`"), so confirm it at review.
  - **Scripts and jest:** `npm run plover`, `test:plover` and the `plover` jest project, and
    `npm run board`, which runs the host.
  - **Tests and fixtures:** `__tests__/plover/` → `__tests__/wire/`.
  - **Source:** `src/plover.js`, `src/plover_types.js`, `src/codegen/plover_tokens.js` and the
    address helpers (`_plover_quote`, `_plover_split`, `bv_plover_split_`, `ploverAddress`,
    `PLOVER_TRACE_MAX`, … 39 identifiers).
  - **The build dir:** `.plover-build/` → `.wire-build/`, and `.gitignore`.
  - **Docs, memory and commands:** `docs/PLOVER.md` → `docs/Wire.md` (see below), `README.md`,
    `USAGE.md`, `LANGUAGE_*.md`, `memory/` (`testing.md`, `workflow.md`, `checking_claims.md`,
    `ticket_worktrees.md`) and `.claude/commands/review.md`.
  - **Notes:** the 20 `notes/plover-*.md` → `notes/wire-*.md`, and every cite of them.
- **No identifier may land on an existing one.** A plain substitution collides:
  `bv_plover_split_` (erlang, the address splitter) would become `bv_wire_split_`, and
  `bv_plover_split` (rust) would become `bv_wire_split`. Both names already exist for the
  payload splitter (`src/codegen/erlang/preambles.js:80`, `src/codegen/rust/program.js:3056`).
  Name the address helpers by what they do (`…_addr_split`, say). The check: the identifiers the
  rename makes, against those already in the tree (`git grep -ohE '[A-Za-z_]*wire[A-Za-z_0-9]*'`),
  share nothing but plain words.
- **Prose:** "Plover" becomes "Wire", capitalised as a name. "The wire" in lowercase stays.
- **Kept:**
  - `notes/naming-opre-2026-12-16.md`, whose subject is the old names.
  - Ticket slugs and `kanban/landed` lines: they are identifiers, and renaming a slug breaks every
    `depends_on` and list line that names it.
  - No message key changes: the rename puts nothing new on the wire.
- **The note:** a dated `notes/naming-wire-2026-12-23.md` with the name and its expansion, the
  capitalisation, the CLI, Brevity's relation to Wire ("a tool for speaking Wire"), and the
  outside names weighed in chat. Those are Square's Wire (a Protocol Buffers library), Wire Swiss
  (a messenger; its protocols are Proteus and MLS), WireGuard, 1-Wire, OpenWire, and HPI's
  teaching "The Wire Protocol". The note also records the dormant `wire` packages on npm,
  crates.io, PyPI and Hex, so it's on record before any SDK is published. It supersedes the
  name in `naming-opre-2026-12-16.md`.

## Notes

- **`docs/Wire.md`:** an uncommitted draft in the main checkout (2026-12-23). It reframes
  `docs/PLOVER.md` around the envelope (an outside of `id`/`fr`/`to`/`ty`, an inside of one
  `op`/`re`/`ex` tuple) and uses the decided `&` address form. Whether it replaces the renamed
  `PLOVER.md` is the user's call: ask before writing `docs/Wire.md` over it.
- **Outside the repo, after landing:** `~/code/kulakanban` reaches `plover/` by a relative path and
  needs `wire/`. A stale, ignored `.plover-build/` may be left in a checkout.
- **Follow-up, at review:** tickets in `.kanban/tickets/` that cite `plover` paths, as
  `tickets-cite-opre-paths-renamed-to-plover` did for the last rename.
- **Test runs:** the full suite (the rename reaches every target's preamble), plus
  `test:wire` and `test:board`, and the board run through the host
  (`wire run kanban/bv .kanban --print`).

## Decision (the user, 2026-12-23)

`docs/Wire.md` replaces `docs/PLOVER.md`, merged and reworked as needed.

## Done

- 141 paths moved (`plover/` → `wire/`, `__tests__/plover/` → `__tests__/wire/`, `src/plover*.js`,
  `src/codegen/plover_tokens.js`, the 20 `notes/plover-*.md`, fixtures' `plover.json`), and the
  text of 274 files rewritten, case-sensitively: `plover` → `wire`, `Plover` → `Wire`, `PLOVER` →
  `Wire`, a constant's `PLOVER_` → `WIRE_`. Kept: `kanban/landed`,
  `notes/naming-opre-2026-12-16.md`, and every ticket slug (one is cited, in
  `notes/messaging-a-host-is-joining-2026-12-18.md`).
- **Collisions, each renamed by what it does:** the address helpers on every target are `addr`
  (`_addr_split`, `bv_addr_split_`, `bv_addr_split`; 27 names), since `bv_wire_split_` and
  `bv_wire_split` are the payload splitters. A call node's `plover` field (its address and op)
  is `wireCall`, since `wire` is already an address's field; the codegen allowlist's
  `read:plover` is `read:wireCall`. Checked: no new name equals one in the tree but the plain
  words, and lint shows nothing new.
- `notes/naming-wire-2026-12-23.md`: the name and expansion, capitalisation, the CLI, Brevity's
  relation to Wire, the outside names, the dormant packages, and the collision names. It
  supersedes the name in the 2026-12-16 note.
- Tests: front and js green (590 suites); wire 243 of 245 on the first run, the two (`callback`,
  `lambda_to_reading_param`) setup timeouts while every rust build was cold (the rename changes
  every program), both green alone (27). The board runs through the host:
  `node wire/wire.mjs run kanban/bv .kanban --print`.
- `docs/PLOVER.md` deleted. `docs/Wire.md` (the user's draft) was already the fuller account (the
  envelope's outside and inside, tuples, the `&` address); it gains `PLOVER.md`'s links to the
  tested docs: Marshal / Lifecycle, Wire test messages, Wire / Interop, Remote actors, Function
  subscriptions. Every cite of `docs/PLOVER.md` already read `docs/Wire.md`.
- Rebased onto `main` (f74163ecc). Nine files conflicted, every one a line `main` changed beside a
  renamed word: each is `main`'s side with the rename's substitution applied, the substitution
  checked by reproducing the branch's side exactly from the common base in all nine. `main`'s new
  `plover` text in files that merged cleanly (src/build_root.js, src/fn_forms.js) renamed too.
- Follow-up filed: `tickets-cite-plover-paths-renamed-to-wire` (the top of To Do).

### Probed

| Check | Result |
|---|---|
| every source the front and js tests compile (6,734), on js, erlang and rust: `main`'s output with the rename's substitution applied, against the branch's | 20,328 of 20,328 identical |
| `wire` with no args | `usage: wire build … \| wire run …` |
| the board through `wire run` | prints the board |
| `git grep -i plover`, after the rebase | only `kanban/landed`, `notes/naming-opre-2026-12-16.md`, `notes/naming-wire-2026-12-23.md` and a ticket slug cited in `notes/messaging-a-host-is-joining-2026-12-18.md` |
| lint, the whole tree | no error or warning but `main`'s |

Outside the repo after landing: `~/code/kulakanban` (not on this station) needs `wire/`; a stale
ignored `.plover-build/` may be left in a checkout; no `.claude/settings.local.json` rule names
`plover` here.

## Landing order (review, 2026-12-24)

Land it last of the Accepted tickets: it respells what each touches. Against each (merged with
`origin/main` 2026-12-24):

| Accepted | Conflicts with this branch | `plover` lines it adds |
|---|---|---|
| `an-untyped-rest-param-is-refused` | 2 | 1 |
| `every-bind-takes-one-path` | 6 | 2 |
| `the-front-end-types-once` | 0 | 0 |
| `one-answer-to-what-a-call-replies` | 1 | 0 |
| `the-receiver-lookups-still-matching-one-type` | 1 | 0 |

Once they're on `main`: rebase onto it, resolve each conflict as `main`'s side with the rename's
substitution applied, and rename the `plover` text they added (`git grep -i plover` finds only
what Done lists). Any ticket accepted after this one lands before it too.
