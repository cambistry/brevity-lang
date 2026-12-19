---
created: 2026-12-19
---
# A `use` name is the file's own in an address

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`: a `use` name is the file's own, never its parent's.

`use File` is reached as `~File` (`to: "~File:2:read"`) and its reply comes back
`fr: "~File:2:read"`, as the file named it. Today the host sets a service reply's `fr` to the `to`
it was sent (`File:2:read`, opre/host.mjs, command.mjs, dir.mjs), and a sibling file's reply
carries its path (`/model/a.bv`).

## Order

2 of 6 (`an-in-file-request-s-fr-is-rooted-at-the-file` → this → `an-address-from-beyond-a-file-leads-with-double-colon` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-actor` → `a-port-constructor`).

- **Depends on** `an-in-file-request-s-fr-is-rooted-at-the-file`: `~Name` is that rule's spelling of a
  name in the file.
- **Blocks** `an-address-from-beyond-a-file-leads-with-double-colon`: there, a request from an actor
  the file `use`s, unasked, arrives as `::…` beside this `~Name`.

## Work

- The `use` binding translates both ways: the file's `~Name…` to the host's address going out,
  and the host's back to `~Name…` coming in. For a service (`use File`, `use Command`) and a file
  (`use A = "./a"`, a reply arriving as `~A:…`).
- A request from that same actor that the file didn't make arrives through the parent
  (`::/model/a.bv`, `an-address-from-beyond-a-file-leads-with-double-colon`): two spellings of
  one actor, by design.
- `use File` beside a file-level `@File` can't collide (`~File` against `@File`).

Test (opre, every target): a service's reply and a sibling file's reply each read as `~Name`
through `(:fr)`, and a reply to it routed back.
