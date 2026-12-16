---
created: 2026-12-16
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
