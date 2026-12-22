# A file actor exists from its first message — 2026-12-02

Decided (the user). Supersedes the root's `start.` message in plover (`plover/host.mjs`), which had
no note behind it, and step 2 of "The host" in `board-host-2026-11-27.md` as far as it implies the
host creates more than the root.

## Rule

- **A file actor does not exist until a message is sent to it or a `use!` names it,** whatever
  language it is written in (`.bv` or `.mjs`). `$extend` counts as a message. A plain `use` does
  not: it binds a name and has no effect.
- **The first message creates it.** Its body runs, then the message is handled. Messages that
  arrive while the body runs wait until it is done.
- **One instance per host.** Every sender reaches the same actor; the first to message it brings
  it into existence.
- **Loading the root is running the program.** The root is the one actor that exists without a
  message: the host loads it, and its body runs. There is no start message.
- **A file need not answer anything.** See below.

An actor sets itself up in its own body: it subscribes, reads, sends. Nothing outside it has to
tell it to begin, and no start order is written anywhere. A subscription is a message, so
subscribing to an actor brings it into existence, and an app's actors come up along the chain of
what its root's body reaches.

## The board

The view is the root (`kanban/bv/main.bv` holds what is now `view.bv`). Its body subscribes to the
terminal and to `Board.changes`, which brings the board up; the board's body subscribes to
`Tickets.changes` and `Lists.changes`; theirs subscribe to their folders.

## Why

- **No start convention.** `start.` was a name the host knew and the language didn't. `@watch.`,
  `load!` and the view's `@start.` repeated it a layer down, and the root had to know the order to
  send them in.
- **`use` stays declarative.** Naming an actor never runs anything.
- **No forwarding root.** A root that only starts one other actor is indirection: the actor that
  does the work is the root.
- Compile errors still come at launch: the build compiles every file first. Only a failure while
  an actor is created moves to its first message.

## A file needs nothing to answer

A file actor is valid with no public or protected name: its body may be all it is, run for its
side effects. This reverses, for files, the 2026-11-26 decision in
`eliminate-need-for-the-noop-hack` that an actor with only private names or `use` lines is a
compile error (`src/validate.js:1745`). That check only ever applied to the file's actor, so it
goes. Rust and Erlang must still build such a file as an actor: both decide that by the same check
today.

## `use!`

`use!` is `use` that also brings the actor into existence, for a file loaded for its side effects.
Both forms of `use` take it:

```brevity
use! Audit = "./audit"
Registry.add(use!("./plugin"))
```

- It runs where it is evaluated: a statement when the actor holding it reaches it (in the root, at
  launch; in any other file, when that file comes into existence), an expression when the
  expression is evaluated. Forced loads follow the chain from the root.
- It does not wait for the target's body. Messages to the target wait for it anyway.
- On an actor that already exists it does nothing. In an inner scope, the first run creates the
  actor; later runs do nothing.
- Otherwise it is `use`: the same sources, binding, hoisted manifest entry and `as`
  (`use-as-binding-2026-11-18.md`).
- On the wire it is a one-way `{ op: '$use', to: <address> }`: no id, no reply. The host creates
  the actor if it doesn't exist, and delivers the message to no one; the actor never sees it. A
  host service, which always exists, ignores it.
- A function holding one writes: bringing an actor into existence runs its body. It is named
  `!` or `.`, as for any write.

### Why

- A trailing `!` means "writes" (`bang-returns-self-2026-10-27.md`): this is the one `use` with an
  effect, and the bang says so wherever it is written.
- The expression form overlaps the statement. Where the result is messaged at once
  (`use!("./svc").n()`) the message would create the actor anyway. It is kept because each form of
  `use` takes the bang alike, and the bang is warning enough.
