---
created: 2026-12-16
---
# js: a child actor's file-level service, made and read only in a function, hangs

Found working `board-should-take-a-file-path-and-run-multiple-instances`. On `main`, js only
(erlang and rust reply).

```
\ model/m.bv
use File

config = File("./data.txt")

@look = () : Text -> {
  text, version = config.read
  t Text = text ?? "none"
  t
}
```

```
\ __main__.bv
use M = "/model/m"

@go = () : Text -> M.look
```

`go` never replies on js; erlang and rust reply `"hi\n"`. The same `config` and `@look` in the
main actor reply on js.

Cause, by reading the build: the js init (`src/codegen/javascript/classes.js`, `genOneInitLine`)
sends the `File(...)` and awaits its reply (`_new_N_<cell>`) only before a later init line that
reads the cell. One no init line reads is never awaited, so `#init` returns with the cell unset.
A child made by its first message runs that handler at once, and reads an unset address. The
main actor is made at start, and the reply lands before any message.

Fix: `#init` awaits every creation it hasn't yet, before it returns.

Workaround in the board: `model/sync.bv` makes its `.config.yml` File inside `configure!`.
