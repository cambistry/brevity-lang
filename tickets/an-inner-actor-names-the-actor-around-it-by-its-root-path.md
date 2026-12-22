---
created: 2026-12-19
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

**Question (scope, central design; 2026-12-21):** does this ticket also make an instance write its
own function values at its root path inside it, from creation?

Today an instance's own lambda is `#<:r:@0>` in its own frame (`_fromChild` roots it only on
the way out to its parent). If the file's lambda in `@r` reaches the instance as `#<:r:@0>`, as
the note wants, and the instance has its own `@r` with a lambda (`:r:@0` among its arms), a call
through the file's value runs the instance's own lambda. `..` is what keeps the two apart today.
The note says an instance's own is `#<:~Box:1:@0>`, so the file's spelling only becomes safe once
the instance's own values are rooted too.

- **A (leaning):** this ticket does both, on every target. The instance writes its own function
  values at its root path (`_rootPath()` + its arm), and a call through one of its own is
  recognised by that prefix. `#<..:`, `bv_fn_down_`/`bv_fn_up_`, js `#_down`/`#_fnUp` and the
  rooting in `_fromChild` all go. This takes in part of
  `a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`: its args leaving rooted.
- **B:** split the rooting of an instance's own values into its own ticket, queued ahead of this one,
  with this ticket depending on it.

Nothing is built. Probe on `main` (af01473c2): a file's lambda passed through an instance into
the instance's own instance and replied back out of the file comes back `#<:back:@0>` on js and
rust, but `#<..:back:@0>` on erlang, a `..` leaking out of the file. This ticket fixes that.

Next, once answered: a worktree from `main`. Per A: root an instance's own function values at
creation on js, then erlang and rust. Drop the `..` rewrites both ways. Test: two levels deep, a
construction's arg, a field of a value passed in, one kept and called later, and an instance with an
arm of the file's lambda's name.

## Decision

2026-12-22, with the user: **A**, all in this ticket, on every target. An instance writes its own
function values at its root path from creation (`#<:~Box:1:r:@0>`, `_rootPath()` + its arm), and
a call through one of its own is recognised by that path; a value passed in keeps its spelling
(`#<:r:@0>` at every depth). Both halves are one rule (notes/addresses-are-rooted-at-the-file-2026-12-19.md):
the file's value unrewritten is safe only once an instance's own are rooted, or a same-named arm
in the instance would take a call meant for the file's. `#<..:`, `bv_fn_down_`/`bv_fn_up_`, js
`#_down`/`#_fnUp` and the rooting in `_fromChild` all go. The erlang leak (a value passed two
instances deep and replied out of the file coming back `#<..:back:@0>`) is fixed by it.
