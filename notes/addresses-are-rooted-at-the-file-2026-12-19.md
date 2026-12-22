# Addresses are rooted at the file; a bare name is my parent's — 2026-12-19

Decided with the user, 2026-12-19, in the `inter-actor-piping` design talk. Replaces
`lambda-address-from-an-instance-2026-12-09.md` (an instance's view of the actor holding it as
`..`, deleted). Keeps `from-names-the-sending-scope-2026-11-29.md`'s spellings and extends them to
`use` names and ports. Applies `functions-as-values-2026-11-27.md`
("an address in a value is relative to the actor that holds it") at every boundary. Settles the
source form left open in `messaging-a-host-is-joining-2026-12-18.md` ("a port as a value").

## Decision

### A colon is mine; a bare name is my parent's

- **An address that leads with a colon is in the reader's own namespace,** a path from its root:
  `:outerToB`, `:~B:viaA`, `:~Box:1`. A lone `:` is the reader itself.
- **Any other leading character is a name according to the reader's parent:** the harness's `c`,
  a sibling file `/model/b.bv:go`. A bare name is never anyone's own name, so each level passes it
  on up unchanged, and only the context that named it resolves it. No marker counts depth.
- **It holds for `fr`, `to` and every address in a value.**
- **A file's actors share the file's namespace.** An inner actor writes no address of its own: the
  compiler resolves each lexical reference and writes its root path. A's private `~h` is `:A:~h`
  on the wire, the file's own `~h` is `:~h`. Only a boundary (the host, a port) translates at run
  time.
- **A value passed into an instance keeps its spelling.** An anonymous lambda in `r` is
  `#<:r:@0>` in `r`, in an instance `r` holds and in that instance's instance; a call through it
  goes to `r`'s arm by that path. Lambdas are numbered per actor, and the path keeps them apart:
  an instance's own is `#<:~Box:1:@0>`.
- **`fr` names the function a call came from,** not the hops it took: B's `viaA` calling A sends
  `fr: ":~B:viaA"`; the handler `outerToB` calling B sends `fr: ":outerToB"`; the file's body
  sends `fr: ":"`.
- **An actor's address of itself is `:`.** A constructor replies `{ re: ":", ty: "Box" }`; the
  first boundary re-roots it, and the caller holds `:~Box:1`. No one holds the `:` it started as
  (`instance-address-at-new-2026-11-30.md`: the parent gives the address).

### A `use` name is the file's own

- `use File` is `:File` in the file (`to: ":File:2:read"`), and its reply comes back
  `fr: ":File:2:read"`. `use A = "./a"` likewise: `:A`. The binding translates both ways: to the
  parent's name going out, back to `:Name` coming in.
- A port's `use` is resolved from its home, so a bare `./lib` from inside a port would mean the
  adopter's: every `use` name being local keeps it the port's own.
- An actor reached both ways has two spellings, by design: a sibling file `use`d as `:A` that
  sends a request unasked arrives as `/model/a.bv`.

### A port is a boundary

- **`port` is a reserved word,** an expression that makes something and ports it: `port { … }`,
  `port *Integer = 0`. So `@Worker = (name Text) -> port { … }` is a function whose body is that
  expression, as are `() -> { setup = …; port { setup } }` and the like. The provider opts in by
  what it answers; the call is unchanged (`w = Lib.Worker("indexer")`), and the service doc reads
  the port from the reply type.
- **A ported instance belongs to two spaces.** Toward its adopter it's the root of its own
  namespace, and its parent is the adopter. It also keeps the lexical space of its home file,
  where it was declared: meaningful to it, there to query and interact with, but not expressible
  as a ported child (below).
- **Toward the adopter, the boundary translates one level:** the adopter's own `:x` reaches the instance as bare `x`, and the
  instance's own `:y` goes out as the adopter's `:w:y`, `w` being the adopter's name for it.
  Ported instances nest, one level at each.
- **Porting severs the home file from the adopter's side.** The home file isn't on the instance's
  address path, a retransfer to another adopter changes nothing it can name there, and it no
  longer receives local messages from home.
- **The home space stays the instance's own.** Its code runs where it was allocated, and its
  closures reach home names there: it can call them, hold what they answer, and query them.
- **The instance's own frame is its home file's; the port adapter is the only place the adopter's
  frame exists.** It's compiled like any instance of its home file, and the adapter translates
  between the two frames:

  ```brevity
  fn = { … }
  Ctor = () -> port {
    @do = { fn }
  }
  ```

  The adopter's `child.do` reaches the port as `{ op: "do" }` and is routed to `:Ctor:1:do`, in the
  home file's scope, where `do` reaches `fn`. A call home carries `fr: ":Ctor:1:do"`, a real home
  address, and its reply routes there as any reply does. The reply to the adopter goes out
  `fr: ":Ctor:1:do"` and the adapter writes it `:do`; the instance's self `:Ctor:1` is `:` to the
  adopter.
- **The adapter translates only addresses under the instance's prefix** (`:Ctor:1:…` ↔ `:…`).
  Any other home address has no translation: that's how a home name can't cross (below).
- **An address the adopter hands in gets a home-frame spelling under the instance's prefix.** The
  adapter records the hand-in (`relay`) and gives the instance a token under `:Ctor:1:`; a call to
  it is caught there and sent to the adopter's `relay`. The instance can't hold it bare: in the
  home frame, bare is the home file's parent.
- **Home can't reach in.** `:Ctor:1:do` exists in the home frame for the instance's own `fr` and
  replies; a request to it from home is refused. The adapter is the only way in.
- **A home name can't cross to the adopter's side.** There is no spelling of it there: the
  instance can't know what, if anything, the adopter calls its home file. Handing one out
  (replying it, passing it to something the adopter gave) is a compile error wherever the compiler
  sees it; one it can't see (a home value held and handed out later) fails translation at the
  adapter, at run time.
- **A port sends only to what it was handed or what it negotiated** (`use`, or an interface like
  it). The adopter resolves each call against its record of what it handed in, as the host does
  between files (`across`, `calledBack`): a spelling inside the port is the adopter's choice, never
  decoded alone.
- **A bare name passed through to the port goes on up as is,** a direct path; `relay = (msg Text)
  -> report(msg)` then `w.run(relay)` hands it the adopter's own `relay`, which can log, filter or
  refuse on the way. Policy needs mediation; a direct path can't precompute it
  (`messaging-a-host-is-joining-2026-12-18.md`).

### Porting what's already made: `port!`

```brevity
A Svc = actor { … }      \ a working service

@claim! = { port!(A) }
```

```brevity
C = () -> *{ … }

@instance = {
  c = C()
  c.jzoojz
  port!(c)
}

@instance = C()(.jzoojz) |> port!
```

- **`port` makes, `port!` moves.** `port` makes what it ports (an actor body, a cell), in one
  step, with nothing local to invalidate. Anything already made, a declared
  actor or an instance, is ported with `port!`; `-> port A` is not a form, since it would leave
  `A` a live local meaning the port has severed.
- **`port!` takes any value and answers a port of it** to the caller, who becomes its adopter. A
  fresh value (`C()(.jzoojz) |> port!`, the tap of `plover-call-objects-and-tap-2026-12-15.md`) has
  nothing to invalidate.
- **A binding given to `port!` becomes unbound,** never `null`: its type stays the actor's own
  interface (`A Svc`, not `Svc | null`), and a bare `Actor` is refused, since the port's service doc
  needs the interface.
- **A read of an unbound binding fails:** at compile time where the move is visible (`c` after
  `port!(c)` in one block, and a closure that captured `c` before it), at run time otherwise, as
  an error reply (`A`, read by a handler after `claim!` has run).
- **A second claim fails.** The file handles one message at a time, so exactly one `claim!` ports
  `A`; a second is a read of an unbound `A`. Claiming twice is an error, not an empty success. No
  check for whether a name is bound until a case needs one.
- **The frame is the constructor form's, with the actor's home address as the prefix:** `:A:…` ↔
  `:…`, `:C:1:…` ↔ `:…`. Its state carries over.
- **It takes effect at a turn boundary.** Calls already delivered finish; later ones from home are
  refused (home can't reach in).
- **Addresses handed out before the port** (`#<:A:get>` held by another actor, or a `jzoojz` that
  registered `c`) stay valid in the home frame, so the compiler can't see them; their sends are
  refused at the adapter, at run time.

### `..` is the file system's

- `..` in an address is reserved for file-system references (`use "../lib/x"`), never a spelling
  of the actor holding an instance.

## Why

- **It's the wire as it stands.** Today's in-file `fr` (`:outerToB`, `:~B:viaA`, `:`) and the
  host's bare outside names already read this way; what changes is `use` names, the port boundary
  and `..`.
- **Every translation is local.** A boundary rewrites one level; no actor needs a global name.
- **A file under its host and an instance under its adopter are the same data flow,** one rule.
- **No depth marker:** a bare name is never local at any level, so passing it on literally is
  always right.

## Considered

- **`..` a level for an instance's holder** (`#<..:r:@0>`, the 2026-12-09 note). Every
  instance's view of a value differed, and each crossing rewrote it; a root path is one spelling
  in the whole file.
- **Bare in-file names, `::` per level from beyond.** Its spellings fought the wire (every in-file
  `fr` changing) and needed counted depth, which bare-is-my-parent's doesn't.
- **`port { … }` as a singleton.** A port exists to not be named locally; declaring one by name
  contradicts it. `port!` moves a declared actor instead.

## Open

- **The port's negotiated interface:** what a ported instance may reach beyond what it was handed,
  and how it asks.
- **The token for an address handed in** (`:Ctor:1:<n>`): its spelling under the instance.
- **The `@` spelling on the wire.** The user prefers `@` off the wire.
- **The runtimes' internal sentinels** (`__parent`, `__inner`, `__test`, `__loop`) travel as `fr`
  today; they're safe only if no `@__x` or `~__x` can be declared.
