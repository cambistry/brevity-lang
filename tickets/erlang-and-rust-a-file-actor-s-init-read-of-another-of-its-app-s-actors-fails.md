---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-and-rust-a-file-actor-s-init-read-of-another-of-its-app-s-actors-fails
---
# erlang and rust: a file actor's init read of another of its app's actors fails

Blocks `board-should-take-a-file-path-and-run-multiple-instances` on erlang and rust: its models
read the board's folder at file level from `model/place.bv`. On `main`.

```
\ model/p.bv
use Command

@folder = () : Text -> {
  l List[Text] = Command.args
  t = List.first(l) as Text
  t
}
```

```
\ model/m.bv
use P = "/model/p"

f Text = P.folder
n *Integer = 7

@n = () -> n
```

```
\ __main__.bv
use M = "/model/m"
```

Three `n` sent at once to `/model/m` (`host.send`, `to: '/model/m'`), args `['b']`:

| target | replies |
|---|---|
| js | `7 7 7` |
| erlang | `null null null`: answered before its body ran |
| rust | none: `bv_as:'asraw2_f': the destructure got 0 values for 1` |

The same `m.bv` whose init reads a host service instead (`line List[Text] = Command.args`) replies
`7 7 7` on all three.

Seen in the board on erlang (opre `--trace`): `model/lists.bv`, its init waiting on
`/model/place`'s `folder`, answers the board's `$sub changes` with `re: null` and sends its
`columns` read `to: null`, its File not yet made.

Where to look:
- erlang: `bv_await_line_` (`src/codegen/erlang/preambles.js`) handles "anything else that comes
  meanwhile" while an init waits on a reply, and opre's erlang adapter (`opre/erlang.mjs`) settles
  `create` on the actor's first wait. The host's contract (`deliver`, opre/host.mjs) is that a
  message waits for its actor's body to run, and a reply to what the body asked reaches it while
  it runs.
- rust: the init's reply from another app actor is not taken as the read's value.

Done when the table reads `7 7 7` on every target, as an opre test.

## Done

- erlang (`src/codegen/erlang/program.js`, `preambles.js`): `start`/`main` set `bv_in_body_` while the
  body runs. While it's set, `bv_await_line_loop_` keeps a request that comes during a wait in
  `bv_line_q_`, which the idle loop takes first, instead of dispatching it.
- rust (`src/codegen/rust/program.js`): `bv_in_body` and `bv_held`. While the body runs,
  `await_response_in` and `await_new_response_in` hold a request that comes during a wait. `main`
  takes the held requests in order once the body has run, then reads stdin. The rust failure was
  the same cause: the three `n` were handled mid-body.
- Classes are untouched: an instance's address reaches its caller only after its construction,
  so no message can reach one mid-body.
- Test: `__tests__/opre/body/body.test.js`, on js, erlang and rust. Three messages reach `/model/m`
  while its body waits on `/model/p`; one more goes through the root.
- Filed in Inbox: `js-a-main-of-only-use-lines-builds-no-actor` (on `main`).

### Probed

| shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| body reads another app actor, 3 messages meanwhile | `7 7 7` | `null null null` | panic, destructure got 0 values | `7 7 7` | `7 7 7` | `7 7 7` |
| body reads a host service (`Command.args`), 3 messages meanwhile | `7 7 7` | `7 7 7` | `7 7 7` | `7 7 7` | `7 7 7` | `7 7 7` |
| through the root (`@go = () : Integer -> M.n`) | 7 | not run | not run | 7 | 7 | 7 |
| a body's read that calls back (`m` uses `p`, `p` uses `m`) | refused: "uses itself" | refused | refused | refused | refused | refused |
| the bv board `--print active` with `board-should-take-…`'s branch merged in | not run | hangs ("no actor answers null") | not run | prints | prints | prints |

A body waiting on a construction while messages come is in the board row: `model/lists.bv` makes its Dir and File in its body while the board asks it. A main of only `use` lines fails on js on both `main` and the branch: the
Inbox ticket above.
