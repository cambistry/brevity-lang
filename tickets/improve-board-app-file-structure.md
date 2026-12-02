---
created: 2026-12-02
---
# Improve board app file structure

Classes should go in a classes folder, external and system resources in sensible places, etc.

## Decision (the user, 2026-12-02)

`kanban/bv/`: `__main__.bv` (the view, the root) at the top; `model/` the data actors (board,
tickets, lists, claims); `view/` the view's parts (carry, peek, print); `system/` the host actors
in JS (terminal, process, clock, git, station). Types stay in the actor files that own them.
