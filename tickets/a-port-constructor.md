---
created: 2026-12-19
assigned: Chriss-Mac-mini
---
# A constructor should be able to return a port

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "A port is a boundary", from `inter-actor-piping`.

Today: nothing of it is built.

Expect: a constructor written `-> port *{ … }` makes an instance that is a port to its adopter:

```brevity
@Worker = (name Text) -> port *{
  @run = (report (Text) -> ()) -> {
    report(name + " is done")
  }
}
```

```brevity
use Lib = "./lib/worker"

w = Lib.Worker("indexer")

@watch = (report (Text) -> ()) -> {
  w.run(report)
}
```

## Order

4 of 5 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-constructor` → `a-port-actor`).

- **Depends on** the three before it, and `a-constructor-is-a-function-returning-an-actor`
  (Queued): `port { … }` is an expression of the actor literal's kind.
- **Blocks** `a-port-actor`: `port` is this adapter, with a move.

## Work

Expect:

- `-> port` on a constructor: the provider opts in. `port` is a keyword only right after a
  constructor's `->` (a param named `port` stays, `__tests__/xml/tags.test.js`). The call is
  unchanged; the service doc marks a port constructor.
- The instance belongs to two spaces: toward its adopter, the root of its own namespace (its
  parent the adopter); and its home file's lexical space, still its own. Toward the adopter the
  boundary translates one level: the adopter's own `:x`
  reaches it as bare `x`; its own `:y` goes out as the adopter's `:w:y`. A bare name the adopter
  passes through goes on up unchanged.
- It sends only to what it was handed or `use`d. The adopter resolves each call against its
  record of what it handed in (as `across`/`calledBack` do in opre/host.mjs), never by spelling
  alone.
- Severed from home on the adopter's side: no local message from its home file reaches it, and a
  retransfer to another adopter changes nothing it can name there.
- Home names stay usable: it calls them, holds and queries what they answer.
- The instance is compiled as any instance of its home file, in the home frame; the port adapter
  translates between frames. `w.run` arrives `{ op: "run" }` and routes to `:Worker:1:run`; a call
  home carries `fr: ":Worker:1:run"` and its reply routes there; out to the adopter
  `:Worker:1:run` is `:run`, `:Worker:1` is `:`.
- The adapter translates only addresses under the instance's prefix. An address the adopter hands
  in is recorded and given a token under that prefix, which the adapter sends back out to the
  adopter's address. Home can't request `:Worker:1:…`: the adapter is the only way in.
- A home name can't cross to the adopter's side: replying one, or passing it to something the
  adopter gave, is a compile error wherever the compiler sees it; otherwise it fails translation
  at the adapter, at run time.
- Ported instances nest: one a ported constructor hosts is under the port, one level at each.

Tests to write (opre, every target): the app above; the callback passed through and mediated
(`relay = (msg Text) -> report(msg)`); a port's `use` of a service; a call home; a home name handed out refused at compile time, and one the compiler can't see failing at the adapter; a ported constructor hosting another.

## Blocked

On the three before it landing (2026-12-19): `an-in-file-request-s-fr-is-rooted-at-the-file` and
`a-constructor-is-a-function-returning-an-actor` (both in Review),
`a-use-name-is-the-file-s-own-in-an-address` (blocked on a question) and
`an-inner-actor-names-the-actor-around-it-by-its-root-path` (waiting on the first). Nothing is
built.
