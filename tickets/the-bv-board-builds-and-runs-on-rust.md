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

## Investigation (2026-12-12)

Each error site appears twice in a generated file (the cause count is half the error count).
A scratch app of one handler per shape reproduces 1-8 alone; 9-15 so far only in the board.

On the branch (uncommitted in the worktree), 70 > 55:

1. A local function's own cells are untyped in its type env: `genRustFnMethod`
   (`src/codegen/rust/expressions.js`) builds it from params and body alone, where a handler
   merges the cells' types (`handlers.js`, `genRustPublicFnCode`). So `Math.max(1, height - 4)`
   in `paint! = { … }` takes the f64 path (`BigInt as f64`). Cells now lead the env; lambda arms'
   `capTypeEnv` (`genRustLambdaArms`) got the same.
2. `Math.min` / `Math.max` of Integers passes a cell read raw (a `Value`) to `std::cmp::min`
   (`Value: Ord`): converted with `bv_to_bigint` first.

Open, reproduced alone:

3. A regex method on a `Text` local passes the `String` where `&str` goes: `is_match(line)`,
   `replace_all(folded, …)`, `find(body)` (`Text.contains`, `Text.replace`, `Text.after` with
   a regex). lists 4, tickets 4.
4. `List.at` of a `List[Boolean]` cell as a Boolean: an `and` operand
   (`own = i >= 0 and List.at(claimOwn, i)`) or an `if` condition stays a `Value`.
   `__main__` 6, print 2.
5. `List.sum(...)` gives a `Value`: compared (`> space`, `<= space`) or bound `y Integer`.
   `__main__` 6.
6. A Boolean local appended to a List (`List.append(stale, old)`): `bv_val(&bool)`, and `&bool`
   has no `IntoValue`. `__main__` 4.
7. Text ordered against a literal (`c >= "\u{300}"`): `String` beside `&str`. tickets 4.
8. A `*Integer` local as a function's value (`at`, `heading`): `bv_val(refs.get(…))` where a
   `BigInt` goes. tickets 4, peek 4.

Open, board only (not yet reduced):

9. An untyped bind of a cell read in a local `!` function with params
   (`was = heightsForgotten`, then `was == heightsForgotten`): `was` is a `Value`. `__main__` 2.
10. A call into another file's actor compared to a literal (`Carry.keyed(board, k) == 1`):
    `Value == BigInt`. `__main__` 2.
11. A record's field in a lambda bound or read as `Text` (`c.last`, `List.at(board, col).slug`):
    `asraw` binds a `Value` to a `String`. `__main__` 4.
12. A file-level bind read as a Boolean beside `false` (`watching`): `Value` vs `bool`.
    `__main__` 1.
13. `n = List.size(entries)` in a `sub` handler: bound `n: Value` from a `BigInt`, then compared
    with a cell and written to it. faults 3.
14. `if (first == "*") "inbox" else first` in a lambda: `&str` where `String`. board 2. Close to
    `rust-a-text-if-of-a-literal-beside-a-recursive-call-s-concat-doesn-t-build`.
15. `r Text = if (…) "unchanged" else Tickets.save_body!(…)`: the awaited reply is a `Value`
    bound as `String`. editor 1. The typed-bind variant of the done
    `rust-a-call-on-an-actor-as-an-if-s-branch-beside-a-literal-doesn-t-build`.
16. `was = text ?? ""`, `text` from an untyped destructure of a store read
    (`text, version = tickets[name].read`): `json!("")` / `Value` where `String`. tickets 2.

Common thread of 4, 5, 9-13, 16: a value whose Brevity type is known stays a rust `Value` at a
typed use; each is a dropped type at one codegen site.

To check: `node opre/opre.mjs build --target rust kanban/bv`, then per file copy
`.opre-build/<file>.build/build.rs` to `.opre-build/rust/src/main.rs` and
`cargo check --release --message-format short`. The repro app is the worktree's
`.scratch/rep/__main__.bv` (an app path is read from the cwd, never absolute: `/` paths are
app-root-relative).

## Done (2026-12-13)

On `t/the-bv-board-builds-and-runs-on-rust`, uncommitted. The board builds on rust (0 cargo
errors over its 11 files), `--print` gives js's output line for line, and
`kanban/profile-bv.mjs --target rust` runs through; rust's column is in
`notes/opre-targets-2026-12-10.md` (measured with js and erlang the same day). Beyond the typed
uses of the investigation, running it needed:

- **Each dispatch arm a method of its own** (`armsAsMethods`, src/codegen/rust/handlers.js):
  `__main__`'s one 610 KB `handle_op_body` took hours to optimise; its release build is about
  3 minutes.
- **The host runs while a rust actor does** (opre/rust.mjs, host.mjs): a child unref'd let node
  exit while an actor waited on a reply, which then read the end of its input. They end at the
  host's `close`, as erlang's VM does. Test: `__tests__/opre/targets` (`run … waits on a reply`).
- **A turn taken inside an instance's wait** leaves what it queued to the turn outside
  (`receive`, program.js): it spun, as `bv_run_deferred` does nothing at `inst_depth > 0`.
  Test: `__tests__/classes/instance_waits`.
- **A reply to an outer wait, arriving during an inner one, is kept for it** (`bv_arrived`,
  `bv_next_msg`): `receive` dropped it, and the board's nested arranges hung. Test:
  `__tests__/services/waits_inside_waits`.
- **A term's or Tuple's map built as `_bv_map`**, not `m`, which a local `m` in a lambda read
  instead of its own (the Inbox's dates, so its order). Test:
  `__tests__/types/values_built_of_a_local_named_m`.

Full suite green (30024, then opre 101). Filed from it: `erlang-a-subscription-through-an-instance-s-read-of-another-actor-never-hears-its-reply`,
`rust-a-tuple-bound-in-a-lambda-doesn-t-build`,
`a-lambda-replying-a-named-arg-call-s-reply-gives-a-cons-list-on-js-and-rust` (Exterminate),
`js-text-of-an-integer-compiles-and-throws-at-runtime` (Inbox).

Left: rust's start goes quiet for the profiler before it has read the ticket files (89 messages,
3 reads, where js and erlang read all 1042), and its first key takes 1.5 s; how its start is
ordered isn't traced.
