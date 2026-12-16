---
created: 2026-12-16
---
# The board's files as YAML

The board's `.config.yml` is YAML (decided in
`board-should-take-a-file-path-and-run-multiple-instances`). Its other files might be too: the
columns file (`columns`, `key  Title` lines) and the lists (`lists/<status>`, one slug a line).
"A problem for another day" (2026-12-16).

## Open

- Which files: `columns`, `lists/`, or both; one file or one a column.
- A YAML reader: the board's first is a subset codec for `.config.yml`; these would want more of
  YAML (sequences, at least).
- Every station's board and the ticket scripts (`kanban/*.mjs`) read these files: they move
  together.
