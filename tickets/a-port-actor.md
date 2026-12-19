---
created: 2026-12-19
---
# A port actor

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "A port is a boundary of the same kind",
for a singleton: the boundary without construction.

```brevity
@P = port {
  @fn = ()(:fr) -> { return fr }
}

@go = () : Text -> P.fn()
```

As `actor { … }` declares a singleton, `port { … }` declares one behind a port: the root of its own
namespace, its declaring file its adopter.

## Order

5 of 6 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-address-from-beyond-a-file-leads-with-double-colon` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → this → `a-port-constructor`).

- **Depends on** all four addressing tickets, `an-address-from-beyond-a-file-leads-with-double-colon`
  above all: the port is a boundary of that kind.
- **Blocks** `a-port-constructor`: the same boundary, with construction added.

## Work

- `port { … }` parses where `actor { … }` does, public (`@P`) and private (`P`). `port` is a
  keyword only there (a param named `port` stays, `__tests__/xml/tags.test.js`).
- The file's addresses reach it under `::`: `go` calling it, `P.fn` reads `fr` as `::@go`. A
  callback the file got from outside, passed in, arrives one level deeper (`&::::c:cb`).
- Its own addresses go out re-rooted under the file's name for it: its `@fn` is the file's `@P:@fn`.
- A request from outside the file to `@P` reaches it only as the file routes it: pass-through
  (`::::c`) or the file's own call.
- What the service doc shows for a port actor.

Test (opre, every target): the app above, `go` replying `::@go`; a callback from outside passed
through to `P` and called back; a reply from `P` routed out.
