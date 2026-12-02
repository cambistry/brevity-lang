---
created: 2026-11-25
---
# Files as addressed values: `Dir` and `File`

Design: `notes/file-views-and-codecs-2026-11-27.md`, which revises
`notes/files-as-addressed-values-2026-11-25.md`, and `notes/type-views-get-and-put-2026-11-28.md`,
which revises its view types, and `notes/file-and-dir-are-host-services-2026-11-29.md` (File and Dir
built into the host). Mocked up in `kanban/speculative/board.bv`.

```brevity
use Dir, File

type TicketMeta(status: Text?, created: Text?)
type TicketFile(Text) {
  front_matter = (doc TicketFile) -> TicketMeta
  set front_matter = (doc TicketFile, fm TicketMeta) -> TicketFile
}

tickets = Dir[TicketFile]("./tickets/*.md")
specs List[Text] = File[Lines]("./columns")

tickets[slug].front_matter.status <- "review"
```

Want: the series below, in order. Each is testable without the ones after it.

Tests (done):
- `a-test-suffix-marks-tests-that-need-a-file-system` (done)

View types (pure, no files):
- `a-one-field-type-declares-self-as-presentations` (done)
- `a-cell-of-a-view-type-takes-writes-through-self-set` (done, then removed)
- `a-type-s-block-declares-no-set` (done)
- `an-as-clause-is-written-without-self` (done)
- `an-as-clause-destructures-the-type-s-construction` (done)
- `a-type-s-value-is-read-by-under-destructure-unless-it-presents-as` (done)
- `a-set-clause-gives-a-type-s-view-a-put` (done)
- `fix-a-one-name-destructure-takes-the-first-of-several-fields` (done)
- `element-writes-derive-from-a-view-s-get-and-put` (decided: no `[]` through a view in this
  series; later work, after `design-bracket-access`)
- `a-field-through-a-view-of-its-own-type-is-a-reactive-chain` (done)
- `design-a-view-type-passed-to-a-parameter`

Host file actors:
- `a-thin-node-host-for-compiled-programs` (done)
- `file-should-be-a-host-actor` (done)
- `every-file-on-one-path-reaches-one-representative` (done)
- `file-of-c-binds-a-typed-address` (done)
- `dir-of-c-is-a-keyed-collection-of-files` (waits on `design-bracket-access`)
- `the-browser-refuses-file-and-dir` (Future Work)

The board's other capabilities (actors beside it, not file actors):
- `a-clock-actor-beside-the-board` (done)
- `a-terminal-actor-beside-the-board` (done)
- `a-git-actor-beside-the-board` (done)

The board:
- `board-bv-s-file-parts-should-use-file-and-dir-views` (waits on `design-bracket-access`)

Open design, taken up when it blocks something:
- `design-a-read-only-file-view`
- `design-positional-focus-stability-under-sub`
- `design-a-dir-as-a-view-type`
- `design-key-focuses-beyond-globs`

Separate: `an-annotation-constructs-its-type-from-the-initializer`, `design-generic-one-field-types`,
`design-where-a-host-s-grants-come-from`, `a-named-field-has-an-automatic-bang-on-a-cell`.
Won't Do: `a-write-needing-the-current-value-is-a-versioned-write` (merged into
`file-of-c-binds-a-typed-address`), `design-an-atomic-write-of-several-presentations` (transactions),
`design-merge-operator-beside-bang-names` (`update`).

Done when the series is done.

## Blocked (2026-12-01)

An umbrella: no work of its own is left. It waits on the series' open tickets:
- `board-bv-s-file-parts-should-use-file-and-dir-views` (Queued; `design-bracket-access` and
  `dir-of-c-is-a-keyed-collection-of-files` have landed, so it can start);
- `design-a-view-type-passed-to-a-parameter` (To Do);
- `the-browser-refuses-file-and-dir` (Hopper);
- `design-a-read-only-file-view`, `design-positional-focus-stability-under-sub`,
  `design-a-dir-as-a-view-type`, `design-key-focuses-beyond-globs` (Plan; taken up when they block
  something).

Done (all landed): everything else in the series above. Next: when the board ticket lands, the
umbrella is done unless the user keeps it open for the design tickets; that's the user's call.
