---
created: 2026-12-19
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-inner-actor-names-the-actor-around-it-by-its-root-path
---
# An instance names the actor holding it by its root path

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "A value passed into an instance keeps its spelling" and "`..` is the file system's".
Replaces `lambda-address-from-an-instance-2026-12-09.md` (deleted).

An actor's lambda passed into an instance it holds is `#<..:r:@0>` there today, `#<..:..:r:@0>`
in that instance's instance (erlang and rust `bv_fn_down_`/`bv_fn_up_`, js's own forms). Under the
rule it's `#<:r:@0>` everywhere in the file, and a call through it goes to `r` by that path.

## Order

3 of 5 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-constructor` → `a-port-actor`).

- **Depends on** `an-in-file-request-s-fr-is-rooted-at-the-file`: the root path is that rule's.
  Independent of `a-use-name-is-the-file-s-own-in-an-address`.
- **Blocks** `a-port-constructor`: an instance inside a ported one is named by its root path.

## Work

- A function value crossing into an instance, or back out, keeps its spelling: never rewritten
  with `..`.
- `..` in an address is an error (a `use` path's `../` stays).
- Every test and fixture writing `..:` in an address follows.

Test (js, erlang, rust, browser): an actor's lambda passed into an instance it holds and called
back, two levels deep, a construction's arg and a field of a value passed in; one kept and called
later.

## Decision

2026-12-22, with the user: **A**, all in this ticket, on every target. An instance writes its own
function values at its root path from creation (`#<:~Box:1:r:@0>`, `_rootPath()` + its arm), and
a call through one of its own is recognised by that path; a value passed in keeps its spelling
(`#<:r:@0>` at every depth). Both halves are one rule (notes/addresses-are-rooted-at-the-file-2026-12-19.md):
the file's value unrewritten is safe only once an instance's own are rooted, or a same-named arm
in the instance would take a call meant for the file's. `#<..:`, `bv_fn_down_`/`bv_fn_up_`, js
`#_down`/`#_fnUp` and the rooting in `_fromChild` all go. The erlang leak (a value passed two
instances deep and replied out of the file coming back `#<..:back:@0>`) is fixed by it.

Probe on `main` (af01473c2): a file's lambda passed through an instance into the instance's own
instance and replied back out of the file comes back `#<:back:@0>` on js and rust,
`#<..:back:@0>` on erlang.

Test: two levels deep, a construction's arg, a field of a value passed in, one kept and called
later, and an instance with an arm of the file's lambda's name.

## Done

One spelling for a function value in the whole file, on js, erlang and rust: a value passed into
an instance keeps it at every depth, and an instance writes its own at its root path from
creation (`#<:~Box:1:r:@0>`). A call through a value is its own only under its root path; any
other goes by its path, the file's own to the file's actor. The `..` rewrites, both ways, are
gone on every target (js `#_down`/`#_fnUp`/`_fromChild`/`#_aside`, erlang
`bv_fn_down_`/`bv_fn_up_`/`bv_fn_aside_`/`bv_up_send_`, rust `bv_fn_down`/`bv_fn_up`/`bv_up_call`).

- **erlang:** a call through another actor's value goes up the holders (`bv_rooted_send_`,
  `bv_holder_`), each answering calls to it while it waits, so the file's lambda passed two deep
  can call back into the instance between (`callbackTwoDown`). Straight to the file's actor, that
  instance sat in `bv_await_`, which doesn't answer calls.
- **js:** a `$new` instance's binding leaves an address already under its path as it is.
- **rust:** a recursive local function's own name in its body is its value at its root path too
  (`selfValue`); unrooted, an instance's call of it went to the file's actor (the reply-shape
  matrix's recursive cases in a class).
- **`..` in a `to` or `fr` is a bad address** on every target (`_opre_bad_address`,
  `bv_bad_address_`, `bv_bad_address`); a `use` path's `../` is a file path, not a segment.
- Tests: `functions/function_value_rooted.test.js` (called there, two levels deep, a
  construction's arg, a field of a value, kept and called later, beside a same-named arm; and
  an instance's recursive local function; passed two in and replied out); `cam/bare_address_fields.test.js` (`..:get`, `:..:get`). Green
  on js, erlang, rust and browser; the js project green (10007).

### Probed

Run on js, erlang and rust (a scratch test; `main` af01473c2 in a scratch worktree).
`Box = (g () -> (Integer)) -> *{ inner = Inner(); … }`, its `@r` holding a lambda of its own.

| shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `b.call(() -> 1)`, called in the instance | 1 / 1 / 1 | 1 |
| `b.deep(() -> 2)`, through to the instance's instance | 2 / 2 / 2 | 2 |
| `Box(() -> 3)`, a construction's arg, called later | 3 / 3 / 3 | 3 |
| `b.field(Held(fn: () -> 4))`, a field of a value | 4 / 4 / 4 | 4 |
| `b.keep!(() -> 5)`, kept, then `b.run()` | 5 / 5 / ex | 5 |
| `b.r(() -> 6)`, beside the instance's own `r:@0` | 6 / 6 / 6 | 6 |
| `b.back(() -> 7)`, two in and replied out | `#<:back:@1>` / `#<..:back:@1>` / `#<:back:@1>` | `#<:back:@1>` |
| `if k > 0 { return b.call(() -> 8) }` | 8 / 8 / 8 | 8 |
| `v Integer = b.call(() -> 11)` | 11 / 11 / ex | 11 |
| `b.mine()`, the instance's own, replied out | `#<:~Box:1:mine:@0>`, all | the same |
| `c.call(a.mine())`, one instance's value called by another | 9 / 9 / 9 | 9 |
| `to: '..:get'`, `to: ':..:get'` | not refused | `bad_address`, all |

The instance's own lambda replied out is typed without `writes` (`['%f', { re: ['Integer'] }]`),
the same on `main`: filed, `an-instance-s-own-lambda-replied-out-is-typed-without-writes` (Inbox).

Not probed: a value passed into a ported instance (ports aren't built yet), and one leaving the
file from an instance (`a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`'s).
