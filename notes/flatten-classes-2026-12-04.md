# Flattening single-instance classes — 2026-12-04

An optimisation, not a language rule. Follows `session-2026-10-29-class-instances.md`, which gave
every instance its own state on rust and erlang and left flattening as a proven-safe optimisation.
Implemented in `src/flatten_classes.js`.

## Decision

- **Its own pass,** AST to AST, after validation and before codegen. A class that qualifies
  becomes cells and private functions of the actor that builds it; codegen sees only ordinary
  cells and functions and knows nothing of flattening.
- **Rust and erlang,** where a call on an instance costs a dispatch (rust) or a process hop
  (erlang). js has no spawned instances and gains nothing.
- **It flattens only what it proves.** A form it doesn't know leaves the class an instance, so a
  new language feature leaves classes unflattened, never broken.
- **A flag turns it off:** `flatten: false` in compile options, or `BREVITY_FLATTEN=off`.
  `BREVITY_FLATTEN=all` turns it on for js too, a quick differential run of the pass.

## What qualifies

- **The class:** private and plain: no supertypes, `as` clauses, class block, nested classes or
  types of its own; positional params. Public cells (`@hits`) and their getters are fine.
- **Its construction:** exactly once in the program, as a top-level cell `c = C(args)` of the
  actor that declares it, with one positional arg per param. That cell's init runs once per
  actor, so the instance is one per actor: an enclosing class's instances each get their own.
- **Its instance never escapes:** `c` is private and used only as `c.f(args)`, positional, for
  the class's own functions; a writer only from a writer. No reply, argument, second cell,
  subscription, `<-`, or read of a cell. So its address is never seen, on the wire or off it.
- **Its body:** uses only its own params, cells and functions, its locals, and the forms the pass
  lists (literals, arithmetic, `if`, `while`, interpolation, List/Text/Math methods, cell reads
  and writes, its own calls, replies). No outer reads, `self`, lambdas or subscriptions. No local
  meets a name of the actor.

## The rewrite

Params and cells become the actor's cells `c__<name>`, functions its private functions
`c__<name>` (`c__fn__<name>` where a cell shares the name), and `c.f(args)` the call
`c__f(args)`. The construction becomes the params' cells, set from the args, then the class's
init, in place. A public cell's notices to subscribers are dropped: no one can subscribe to an
instance no one can address. Setters (`set.n`, `set@n`) are dropped: only `<-` from outside
reaches them. A new name that meets any name in the actor leaves the class unflattened.

## Measured

A class built once at file init, its writer called 20,000 times in one request:

| target | instance | flattened |
|---|---|---|
| rust | 264 ms | 228 ms |
| erlang | 17.0 ms | 4.5 ms |

## Open

- The rules are strict. Widening candidates, by how often the suite meets them: `@`-param
  cells (accessors), reading an instance's cell (`c.n`), outer reads of the actor, lambdas.
  Each is a change to the pass alone.
- An instance built in a handler that doesn't escape the call could become locals: the common
  shape in the suite, and a separate optimisation.
