---
title: "Fix: a `*Map`'s `put!` copies the whole Map, so building one is quadratic"
commit: https://github.com/cambistry/brevity-lang/commit/c1b54437b97895732141ae7134452a1b52881798
---
# Fix: a `*Map`'s `put!` copies the whole Map, so building one is quadratic

Problem: `m.put!(k, v)` on a `*Map` lowers to `m <- m.put(k, v)`, and the js runtime's `_bv_map_put` makes a new Map of every entry (`new Map(m)`), as `remove!` does. A loop of n `put!`s copies n²/2 entries. The web board keeps its copy of the branch's files in a `*Map` by sha (about 1,600), and a profile of a return visit has `_bv_map_put` first, at 2.2 s of 16 s.

```brevity
held *Map[Text, Boolean] = {}
over(items) (i Text) -> { held.put!(i, true) }
```

Expect: a write to a `*Map` no other value holds takes O(1), on every target. A Map read out into another value (bound, passed, returned, sent) keeps its entries when the cell is written after. The front end decides where a write may be made in place (notes/codegen-decides-nothing-2026-12-22.md), and `List.append` on a `*List` is the same question.

## Decisions

- **Written in place, copied once where it's shared.** A cell's write of its own value by `put` or `remove` (`m <- Map.put(m, …)`, which `m.put!` lowers to) is marked `inPlace` on its `MapMethodExpr`, and the cell's declaration too (a state cell's `stateVarDecls` entry, a `RefDecl`): `src/in_place_writes.js`, the front end's last pass. A read of the cell that keeps nothing of its Map (the Map of `size`, `empty?`, `has?`, `get`, `keys`, `values`, `put`) is `passing`; every other read, the runtime's own included, leaves the Map held by another value, and the cell's next write copies it once. `remove` isn't passing: it gives the Map itself when the key isn't in it.
- **Key and value first, then the Map.** An in-place write has its key and value, then reads the cell's Map and writes it, with nothing between that read and the cell's write. Today's js read the Map before its args, so a write another turn made while an arg waited was lost; erlang gives no order. No program can rely on the lost write.
- **Per target.** js: a cell written in place keeps its Map in `#<cell>$` (a function's own, in its box's `raw`), its `#<cell>` a getter that drops the Map's `_bv_own` mark (`_bv_share`); `_bv_map_put_own` and `_bv_map_remove_own` write an own Map and copy any other. rust: the write takes the Map out of its store, writes it and puts it back (`bv_map_put_owned`); a passing read borrows it. erlang reads neither mark: its maps are persistent, a `put` O(log n), never a copy of the whole.

## Done

- `src/in_place_writes.js` (the pass, run last in `src/compile_ast.js`); the marks in `src/tree_contract.js` and shown by `printContract`.
- js: `runtime/map.js`, the cell's getter and setter (`classes.js`), its box (`statements.js` `cellBox`), passing reads and in-place writes (`expressions.js`). rust: `expressions.js`, `program.js`.
- Tests: `__tests__/front/core_types/in_place_writes.front.test.js` (which writes, declarations and reads are marked); `__tests__/core_types/map_in_place.test.js` on every target: a loop of writes reading the cell; a Map bound, passed to an own function and kept in another cell keeping its entries; a function's own cell written 20,000 times in a lambda, then bound and written. With `_bv_share` a no-op, the second and third fail.
- 20,000 writes to a function's own cell: on `main`, js doesn't finish in 31 s nor rust in 60 s (erlang 25 ms); on the branch, js 101 ms, rust 211 ms, erlang 21 ms.
- Follow-ups, filed in Exterminate: `fix-a-list-s-append-copies-the-whole-list` (the same question for `*List`, which the Expect named), `fix-rust-reads-a-cell-s-map-or-list-by-cloning-it` (every other cell's read still clones on rust).

### Probed

One script, each shape on js, erlang and rust (and the browser project on the branch), on `main` and the branch:

| Shape | main js / erl / rust | branch js / erl / rust |
|---|---|---|
| file cell, `put!` in an `over` lambda, the key's test and the value reading the cell | ok / ok / ok | ok / ok / ok |
| file cell read out (bound, passed to an own function, kept in another cell), then written | ok / ok / ok | ok / ok / ok |
| function's own cell, 20,000 `put!`s in a lambda, bound, `remove!` | timeout / ok / timeout | ok / ok / ok |
| a class instance's cell, written by its function, replied between writes | ok / ok / ok | ok / ok / ok |
| written in the file's init body | ok / ok / ok | ok / ok / ok |
| a guard (`if … { return … }`) before the write; the write as the function's tail | ok / ok / ok | ok / ok / ok |
| a public cell (`@p.put!`) with a subscriber reading it | ok / ok / ok | ok / ok / ok |

Not probed: a `*Map` param passed by reference (`(m *Map)`), which isn't marked and writes as before; a subclass writing its base's cell, likewise (an outer read, `to`, is never marked). The board's `copy.bv` compiles only in a page: its writes are the shapes above, and the board's tests run it.
