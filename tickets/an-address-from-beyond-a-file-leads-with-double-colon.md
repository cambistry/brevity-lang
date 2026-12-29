---
created: 2026-12-19
---

## Superseded

By `notes/addresses-are-rooted-at-the-file-2026-12-19.md` (2026-12-19): the `::` scheme it builds was replaced: a bare name is my parent's, and no marker counts depth. For Won't Do, the user's call.
# An address from beyond a file should lead with `::`

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "`::` is a name according to my parent".

Expect: an address that reaches a file through its parent, naming something the file didn't name,
leads with `::`: the harness's `c` arrives as `fr: "::c"`, a reply to it goes `to: "::c"` and the
parent strips the `::`.

Today: the host hands a file its outside callers bare (`c`) and other file actors by path
(`/model/b.bv:go`). Without the colon on in-file names, an outside `c` and an in-file `@c` would
share a spelling, and a reply could reach the wrong actor.

## Order

3 of 6 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → this → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-actor` → `a-port-constructor`).

- **Depends on** `an-in-file-request-s-fr-is-rooted-at-the-file` (in-file names lose their colon, so
  outside names need the mark) and `a-use-name-is-the-file-s-own-in-an-address` (a `use`d actor's
  replies are `~Name`, its unasked requests `::…`).
- **Blocks** `a-port-actor` and `a-port-constructor`: `::` is how an adopter's addresses reach a
  ported actor.
- Once in-file names lose their colon, an outside name and an in-file public one can share a
  spelling until this lands: take it next after the two above.

## Work

Expect:

- A `to` reaching a file is a path from its root, no leading colon: the host writes what's left
  of an incoming address as `@every` or `~B:fn`, never `:every` (`deliver`, `join_([null, ...rest])`).
- The host adds one `::` going in and strips one coming out, in `fr`, `to` and every address in
  a value (by its tag, as `across` does for `%f` values today, opre/host.mjs).
- The opre token splitter reads a leading run of `::` as levels (`::::c`, two); infix `::` stays
  invalid (`opre-colon-separator-2026-11-14.md`).
- Each runtime sends an address that leads with `::` out through its parent.
- A request from a sibling file that the file didn't make arrives as `::/model/b.bv:go`.
- The runtimes' sentinels (`__parent`, `__inner`, `__test`, `__loop`) travel as `fr`: check that
  no `@__x` or `~__x` can be declared, else fix it here.

Tests to write (opre, every target): an outside caller's `fr` read through `(:fr)` as `::c` and
replied to; a function value from outside passed into the file and called back; a sibling file's
unasked request.
