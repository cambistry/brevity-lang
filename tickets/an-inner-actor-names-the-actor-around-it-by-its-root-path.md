---
created: 2026-12-19
blocked: paused
assigned: Chriss-Mac-mini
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

## Blocked

On `an-in-file-request-s-fr-is-rooted-at-the-file` landing (in Review, 2026-12-19). Nothing is
built. That branch writes a function value at its root path and routes a call through one by it
(js `_callRooted`, erlang `bv_rooted_send_`, rust `bv_rooted_call`); this ticket replaces the `..`
forms (`bv_fn_down_`, `bv_fn_up_`, js `#_fnUp`/`#_down`) with that routing, so it's built on it.

Next: once it lands, a worktree from `main`; drop the `..` rewrites both ways and route a held
value's call by its root path from inside an instance (two levels deep, a construction's arg, a
field of a value passed in, one kept and called later).
