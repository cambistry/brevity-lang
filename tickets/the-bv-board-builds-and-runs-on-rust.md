---
created: 2026-12-10
---
# The bv board builds and runs on rust

A follow-up of `build-board-in-rust-and-profile-for-speed`, which hosts each target in opre
(`opre run --target rust <app>`, tested on `__tests__/opre/targets/fixtures/app`) and compares
js with erlang on the board. Rust doesn't build the board yet, so it isn't in the comparison.

`node opre/opre.mjs build --target rust kanban/bv` generates every file; cargo then refuses 10 of
11 (70 errors on 2026-12-10, down from 198 that day). By kind:

- `BigInt` / `String` / `bool` where a `Value` is held, and back (a cell's or a field's value
  meeting a typed bind or operator): about 40.
- `&str` beside `String` in one `if` (a literal branch beside a computed one): 14. Close to
  `rust-a-text-if-of-a-literal-beside-a-recursive-call-s-concat-doesn-t-build`.
- `Value` compared or ordered with `<`, `>`, `==` against a `BigInt`: 14.
- `BigInt as f64`: 5. `&bool: IntoValue`: 4.

By file: `__main__.bv` 40, `model/tickets.bv` 14, `model/lists.bv` 4, `view/peek.bv` 4,
`view/faults.bv` 3, `model/board.bv` 2, `view/print.bv` 2, `view/editor.bv` 1.

To see them: build as above, then for each `.opre-build/<file>.build/build.rs`, copy it to
`kanban/bv/.opre-build/rust/src/main.rs` and `cargo check --release` there.

Want: the board built and run on rust (`--print`, and `kanban/profile-bv.mjs --target rust`),
each shape it needed a test on every target; then rust's row in
`notes/opre-targets-2026-12-10.md`'s comparison.
