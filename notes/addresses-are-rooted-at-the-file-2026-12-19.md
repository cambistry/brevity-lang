# Addresses are rooted at the file; `::` is a name according to my parent — 2026-12-19

Decided with the user, 2026-12-19, in the `inter-actor-piping` design talk. Revises
`from-names-the-sending-scope-2026-11-29.md` (what a request's `fr` holds inside a file and how a
parent translates it), `lambda-address-2026-11-30.md` and
`lambda-address-from-an-instance-2026-12-09.md` (an inner actor's view of the actor around it as
`..`), and the "no `::` on the wire" rule of `opre-colon-separator-2026-11-14.md` (a leading `::`
only). Applies `functions-as-values-2026-11-27.md` ("an address in a value is relative to the
actor that holds it") at every boundary. Settles the source form left open in
`messaging-a-host-is-joining-2026-12-18.md` ("a port as a value").

## Decision

### A file is the root of its own namespace

- **Every scope in a file is named by its path from the file's root, with no leading colon.** A
  colon prefix means internal to the actor that reads it; an address outside the reader never
  takes one.
- **`fr` names the function a call came from,** not the hops it took: B's `fn` calling A sends
  `fr: "~B:fn"`; the file's handler `@outerToB` calling B sends `fr: "@outerToB"`. Private names
  keep `~`, public ones `@`.
- **The file's body sends no `fr`.** It's the root itself, no scope within it.
- **A `use` name is the file's own name,** never its parent's: `use File` is reached as `~File`
  (`to: "~File:2:read"`), and its reply comes back `fr: "~File:2:read"`, as the file named it.
  `use A = "./a"` likewise: a reply from that file arrives as `~A:…`. The `use` binding translates
  both ways, to the host's name going out and back to the file's coming in.

### `::` is a name according to my parent

- **An address that arrives through my parent, naming something I didn't name, leads with `::`:**
  the name as my parent spells it. The harness's `c` reaches a file as `::c`; a reply to it goes
  `to: "::c"`, out through the parent, which strips the `::`.
- **Each boundary adds one `::` going in and strips one coming out.** A leading run counts levels:
  `::::c` is a name according to my parent's parent. The depth is bounded by real nesting, never
  by history: an address passed in and back out returns to its spelling.
- **It applies to `fr`, `to` and every address in a value alike.** A callback the adopter holds as
  `&::c:cb`, passed into a ported instance, arrives as `&::::c:cb`.
- **An actor reached both ways has two spellings, and that's fine:** a sibling file `use`d as `~A`
  that also sends me a request unasked arrives through the parent, as `::/model/a.bv`.
- **Only a leading `::` means anything.** Infix `::` stays invalid on the wire, so source
  `Svc::Point` still can't be read as an address; a leading `::` is already a parse error in
  source.

### A port is a boundary of the same kind

- **The provider opts in, on the constructor:** `@Worker = (name Text) -> port { … }`. The call is
  unchanged (`w = Lib.Worker("indexer")`); the service doc says it's a port constructor.
- **A ported instance is the root of its own namespace,** as a file is under its host. The adopter's
  addresses reach it under `::`: the adopter's `A` as `::A`. A message from the adopter's own body
  carries no `fr`; to the instance it's from the parent itself (its spelling is open, below).
- **Going out, the port re-roots the instance's addresses under the adopter's name for it:** the
  instance's `:go` is the adopter's `~instance:go`. A port that is itself the function (a
  constructor) has no `to` coming in and no `fr` going out: the port is the address.
- **Ported instances nest:** an instance a ported constructor hosts is under the port, `::` added
  in and stripped out at each.
- **Pass-through and mediation are both legitimate, and `::` shows which the code chose.**
  `w.run(report)` hands the worker the client's callback, `&::::ui:onChange`: a direct path.
  `relay = (msg Text) -> report(msg)` then `w.run(relay)` hands it `&::@watch:@0`, one level: the
  adopter can log, filter or refuse on the way. Policy needs mediation; a direct connection can't
  precompute it (`messaging-a-host-is-joining-2026-12-18.md`).

### `..` is the file system's

- `..` in an address is reserved for file-system references (`use "../lib/x"`). It isn't a
  spelling of "according to my parent": `..:fn` would read as a child of the parent, and `..:..:ui`
  is uglier than `::::ui`. Its use for the actor around an inner actor (`&..:r:@0`) goes: under a
  file-rooted namespace, that actor is named by its path from the root.

## Why

- **Every translation is local.** A boundary adds or strips one level; no actor needs a global
  name or to know where an address came from.
- **A file under its host and an instance under its adopter are the same data flow,** and now one
  rule.
- **Taking the colon off in-file names keeps the namespaces apart only if outside names are
  marked.** Without `::`, an outside caller `c` and an in-file public `@c` would share a spelling,
  and a reply could land on the wrong actor; nothing in the file declares the outside name, so no
  check could catch it.
- **`::` is free:** invalid on the wire and a parse error in source, so it can't clash with a
  name.
- **The ugliness is wire-only and rare.** Source never writes an address; depth 1 is the common
  case, and mediation resets it.

## Open

- **`(:fr)` is nullable** (a call from the root has none): its type in the second param group.
- **The `@` spelling on the wire.** `fr: "@outerToB"` carries `@`, and a reply's `to` is that `fr`;
  the user prefers `@` off the wire otherwise. Whether public names lead with `@` in every address,
  or only as a return path, is unsettled.
- **What `fr: "::"` (the adopter's root, through a port) is written as,** if anything other than
  the bare marker.
- **A counted spelling of depth** (`::3:ui`) for display only, if traces at depth 3 prove
  unreadable. Not on the wire.
- **The runtimes' internal sentinels** (`__parent`, `__inner`, `__test`, `__loop`) travel as `fr`
  today; they're safe only if no `@__x` or `~__x` can be declared.
