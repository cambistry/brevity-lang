---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/build-board-in-rust-and-profile-for-speed
---
# build board in rust and/or erlang and profile for speed comparison

The compilations should exist side by side.

Out of scope: mixing and matching target languages; profiling components or files individually.

## File architecture

Actor files with different extensions sit side by side.

For now, a command-line switch dictates the target language.

## Done

opre builds and runs an app on any one target, chosen by `--target js|erlang|rust` on `opre build`
and `opre run`; each target's build sits beside the others' (`build.mjs`, `build.erl`/`build.beam`,
`build.rs`/`build`, each with its own `.json` record). Erlang actors run in one VM over the router;
rust actors are a process each, built in the app's cargo workspace. `kanban/profile-bv.mjs` takes
`--target`. Design and the measurements: `notes/opre-targets-2026-12-10.md`.

Results (the board over this checkout's `.kanban`):

| | js | erlang |
|---|---|---|
| build, cold | 3.9 s | 27 to 29 s |
| first paint | 1.5 s | 4.0 to 4.4 s |
| start, until quiet | 1.6 s | 4.9 to 5.7 s |
| cursor key, to paint (median) | 28 ms | 14 ms |
| drop | 954 ms | 307 ms |

Rust doesn't build the board yet: follow-up `the-bv-board-builds-and-runs-on-rust` (top of To Do).

Gaps the board found, fixed on every target where they were:
- A file-level `$new` read through the file's own functions was sent to before it existed (js, erlang, rust).
- A function's own cells were shared with the functions it calls (`lists.bv`'s `unlist!` looped forever on erlang and rust).
- `Math.to_integer`/`to_float` of a Text (erlang, rust).
- An `if` whose value is unused, ending in a call (erlang crashed; rust dropped a sub handler's tail).
- Control characters in erlang's JSON lines; `\u` escapes in rust literals.
- Rust: a cell set in a lambda; a cell declared in a branch; a Text or Boolean `if` of literals; an `if`'s, a field's or an element's value as a condition; an index held in a cell.
- Rust: a lambda returning its own cell; a cell set to a value that calls through the actor (`n <- n + f()`); a class's function's own cells.

Tests: `__tests__/opre/targets/` (build and run a small app on each target, side by side),
`functions/own_cells_per_call`, `functions/loop_and_inlined_lambda_bodies`,
`types/if_values_of_cells_and_elements`, and new cases in `library/math`,
`keywords/subscribe_params`, `core_types/text_interpolation`, `services/file_level_sub.fs`,
`types/type_list_fields`, `functions/own_call_as_send_arg`.

### Probed

Each shape run (not only compiled) on `main` (d80a6d40) and on the branch. ✓ the expected reply;
otherwise what came instead.

| shape | js main | js branch | erlang main | erlang branch | rust main | rust branch |
|---|---|---|---|---|---|---|
| own cells: a file function calling one with a cell of the same name | ✓ | ✓ | 1 for 3 | ✓ | 1 for 3 | ✓ |
| own cells: a recursive function | ✓ | ✓ | 0 for 6 | ✓ | 0 for 6 | ✓ |
| own cells: a handler calling a handler | ✓ | ✓ | 1 for 3 | ✓ | doesn't build | ✓ |
| own cells: a class's function calling one of its own | ✓ | ✓ | 1 for 3 | ✓ | doesn't build | ✓ |
| a lambda returning its own cell, in a cell's new value | ✓ | ✓ | ✓ | ✓ | doesn't build | ✓ |
| an if statement last in a loop's body | ✓ | ✓ | compile error | ✓ | "has no code" | ✓ |
| a cell declared in an if's block | ✓ | ✓ | compile error | ✓ | "has no code" | ✓ |
| a List function's lambda writing a cell | ✓ | ✓ | compile error | ✓ | "has no code" | ✓ |
| a Text if of literals on a list's element | ✓ | ✓ | no reply (ESC unescaped) | ✓ | doesn't build | ✓ |
| a condition of a record's field; `and` of cells; an index in a cell | ✓ | ✓ | ✓ | ✓ | doesn't build | ✓ |
| `Math.to_integer` / `to_float` of a Text | ✓ | ✓ | wrong reply | ✓ | doesn't build | ✓ |
| `\u{1b}` in a literal | ✓ | ✓ | no reply | ✓ | doesn't build (`\u` escape) | ✓ |
| a sub handler ending in an if whose last is a call | ✓ | ✓ | actor exits | ✓ | doesn't build | ✓ |
| a function called at file level reading a File made there | sent to null | ✓ | sent to null | ✓ | sent to null | ✓ |
| a file-level sub on a File made there | ✓ | ✓ | never ready | ✓ | subscribes to `:read` | ✓ |
| the board, `--print` | ✓ | ✓ | not run | same output as js | doesn't build | doesn't build (follow-up) |

Not probed: the browser beyond its project's run of the shared tests (all green); a target per
file (out of scope).

Follow-up: `the-bv-board-builds-and-runs-on-rust` (top of To Do): the board on rust, about 70 cargo
errors over 8 of its files.
