---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/remove-the-board-s-workarounds-for-fixed-compiler-bugs
---
# Remove the board's workarounds for fixed compiler bugs

Found reviewing landed fix tickets (2026-12-05). Each fix said the board could drop the
workaround it had needed; none was dropped. Remove each, writing the code as the fixed compiler
allows, and keep the board's tests green. A removal that breaks a test means the fix is
incomplete: file that, and keep the workaround.

- `kanban/bv/model/lists.bv` (`left = List.concat(List.before(held, card), List.after(held, card))`,
  in `drop!`): back to `List.filter(held) (c) -> { c != card }`.
  Fixed by `a-capturing-lambda-beside-a-dir-entry-in-a-function-has-no-arm` (`2f8f60bd`).
- `kanban/bv/__main__.bv` (`if problem != "" { refuse!(problem) } else { begin! }`, and
  `refuse!`): the `Process.error(…)...` / `Process.exit(…)...` sends written in the branch.
  Fixed by `fix-a-silent-send-ending-an-if-branch-in-a-writer-s-tail` (`534e8b74`).

Done when every workaround listed is gone or filed as a remaining bug, and `npm run test:board`
is green.
