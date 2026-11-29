---
created: 2026-11-29
---
# Git should be an actor beside the board, running commands one at a time

From planning the opre sequence (2026-11-29). The git code to lift is in `kanban/board.mjs`
(`git`, `enqueue`).

Want: `kanban/bv/git.mjs`, an opre actor answering `run(dir: Text, args: List[Text])` with
`(code: Integer, out: Text, err: Text)`. Commands run one at a time, in the order they arrive,
with `GIT_TERMINAL_PROMPT=0`. `board.bv`'s `*Git(:dir)` becomes plain calls naming the dir
until a class built over an actor beside the app is designed. Tested in `kanban/bv/__tests__/`
against a temporary repository, exact replies.

## Decisions (2026-11-29)

- `out` and `err` come back raw, untrimmed. Wrapper types over them come later.

## Done (2026-11-29)

- `kanban/bv/git.mjs`: `run!(dir:, args:)` replies `(code:, out:, err:)`, the output raw; a
  command that can't start at all gives code 127 and the error. Commands run one at a time in
  the order they arrive, with `GIT_TERMINAL_PROMPT=0`. A relative `dir` is read from the asking
  file. The op is `run!`: a git command may write.
- `kanban/speculative/board.bv`'s Sync calls `Git.run!(:dir, …)` and reads `code:` and `out:`.
  Its other `host/…` uses are `board-bv-s-file-parts-should-use-file-and-dir-views`'s.
- Tests: `kanban/bv/__tests__/git.test.js`, against a temporary repository.
