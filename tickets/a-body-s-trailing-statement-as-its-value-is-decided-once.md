---
created: 2026-12-23
---
# A body's trailing statement as its value is decided once

Left by `ty-is-the-one-type-field` (2026-12-23; notes/codegen-decides-nothing-2026-12-22.md).
Whether a braced body's last `ExprStatement` is its reply is decided in each codegen:
- JS `src/codegen/javascript/classes.js` (genPublicFn, genFnMethod: "Trailing ExprStatement in
  braced body acts as implicit return");
- Erlang `src/codegen/erlang/program.js` (both function emitters), which `ty-is-the-one-type-field`
  made skip the statements a pass appends after a write (`ADDED_AFTER_WRITE`: `FnReplay`,
  `CellNotify`), so a callback ending in a cell write replies nothing, as on JS and Rust;
- Rust `src/codegen/rust/handlers.js` (`bodyValue`, and the child's at ~314).

Want: the front end lowers it to an `ImplicitReturn`, or marks the body as replying nothing, once.
The codegens read that, and the three copies go.

## From `ty-is-the-one-type-field`'s review (2026-12-23)

A function whose body ends by calling a silent function (`f...`, a `.` signature's call) is itself
silent: typed with no reply (`writes`, no `re`), and a named one is refused unless its name ends
in `.`. An inline lambda (`(s) -> { s.dismiss... }`) has no name and is typed silent. The tail rule
never takes such a call as the body's value. This replaces `ty-is-the-one-type-field`'s `[]` as the
reply of a call through a signature with no reply (src/typing.js, `sig.re ?? intern([])`). The rule
goes in `notes/` before this ticket closes.
