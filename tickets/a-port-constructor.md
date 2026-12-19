---
created: 2026-12-19
---
# A port constructor

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "A port is a boundary of the same kind", from `inter-actor-piping`.

```brevity
@Worker = (name Text) -> port {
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

6 of 6 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-address-from-beyond-a-file-leads-with-double-colon` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-actor` → this).

- **Depends on** `a-port-actor` (the port boundary, as a singleton), and through it the four
  addressing tickets.
- **Blocks** nothing filed. `inter-actor-piping` is done when this lands.

## Work

- `-> port` on a constructor: the provider opts in. `port` is a keyword only right after a
  constructor's `->` (a param named `port` stays, `__tests__/xml/tags.test.js`).
- The call is unchanged; the service doc marks a port constructor, and the binding's type says
  it's a port.
- The instance is the root of its own namespace: the adopter's addresses reach it under `::`
  (`w.run(report)` hands it `&::::ui:onChange` for a callback from outside the adopter), and its
  own go out under the adopter's name for it (`~w:run`).
- A port that is itself the function (a constructor) has no `to` coming in and no `fr` going out.
- Ported instances nest: an instance a ported constructor hosts is under the port.
- Open in the note: how a message from the adopter's body (no `fr`) reads to the instance.

Test (opre, every target): the app above, the callback passed through (`::::`) and mediated
(`relay = (msg Text) -> report(msg)`, `::`), and a ported constructor hosting an instance.
