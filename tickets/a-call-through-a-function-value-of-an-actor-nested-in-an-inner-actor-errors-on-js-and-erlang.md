---
blocked: design
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-through-a-function-value-of-an-actor-nested-in-an-inner-actor-errors-on-js-and-erlang
---
# Fix: A call through a function value of an actor nested in an inner actor errors on js and erlang

Follow-up of `an-in-file-request-s-fr-is-rooted-at-the-file` (accepted 2026-12-19,
`notes/addresses-are-rooted-at-the-file-2026-12-19.md`). That branch writes an inner actor's or an
instance's function value at its root path and routes a call through it to that actor.

Problem: one level further in, the value is written right but the call doesn't reach it:

```brevity
Outer = actor {
  Inner = actor {
    g = { 9 }
    @give = { return &g }
  }
  @give = { Inner.give() }
}
@nested = { Outer.give() }
@callNested = () : Integer -> {
  k = Outer.give()
  return k()
}
```

| | `nested` (expect `#<:~Outer:~Inner:~g>`) | `callNested` (expect `9`) |
|---|---|---|
| js, that branch | `#<:~Outer:~Inner:~g>` | `ex: error` |
| erlang, that branch | `#<:~Outer:~Inner:~g>` | `ex: error` |
| rust, that branch | `#<:~Outer:~Inner:~g>` | `9` |
| js, `main` | `#<:~g>` | `ex: error` |

## Expect

- `callNested` replies `9` on every target, with a runtime test beside
  `__tests__/cam/rooted_addresses.test.js`; an instance inside an inner actor checked the same.

## Done

- js: `_callRooted` passes a rooted call on down through each actor its path names (`within`).
- erlang: a singleton inside a singleton gets a `bv_rooted_pid_` row at its full root path
  (`~Outer:~Inner`), read in its holder's process. A held actor whose path still has more after
  its own prefix passes the call on (`bv_fn_op_` answers `rooted`).
- Found on the way, on every target: an instance of a class declared in a singleton was addressed
  under the singleton's internal class name (`#<:~Outer_singleton:~Box:1:~f>`). It's now under
  the cell, `#<:~Outer:~Box:1:~f>` (`class_sites.js`).
- Test: `__tests__/cam/rooted_addresses.test.js`, "a function value of an actor nested in an
  inner actor, called": the inner actor's inner actor's value and an instance's in an inner
  actor, each replied and called.

### Probed

The ticket's shape in its other places, run (js, erlang, rust), on `main` (af01473c2) and the branch:

| shape | js main | js branch | erlang main | erlang branch | rust main | rust branch |
|---|---|---|---|---|---|---|
| inner actor's inner actor's private fn, called | ex | 9 | ex | 9 | 9 | 9 |
| the same, replied | `#<:~Outer:~Inner:~g>` | same | same | same | same | same |
| its lambda, called with an arg | ex | 2 | ex | 2 | 2 | 2 |
| three singletons deep (`~Outer:~Mid:~Deep:~d`) | ex | 4 | ex | 4 | 4 | 4 |
| an instance's in an inner actor's inner actor, called | 7 | 7 | 7 | 7 | 7 | 7 |
| an instance's in an inner actor, replied | `~Outer_singleton` | `~Outer` | `~Outer_singleton` | `~Outer` | `~Outer_singleton` | `~Outer` |
| handed to another inner actor that calls it | ex | 9 | ex | 9 | 9 | 9 |
| the same, by a named arg | ex | 9 | ex | 9 | 9 | 9 |

Not probed: an instance inside an instance's singleton (no fixed path, `underInstance`). That's
covered by `an-inner-actor-names-the-actor-around-it-by-its-root-path`.

## Blocked

2026-12-22, at the bulk landing (the user): waits on the coming restructure. Accepted, but not
landed: its branch and the root-path branch each add their own mechanism for the same call (a class's function value
reaching the file's actor, or an actor under it), and the root-path rule (`an-inner-actor-names-the-actor-around-it-by-its-root-path`, landing now)
replaces the routing they build on (both rewrite js `_callRooted` (`within` here, `below` there) and erlang's routing of a value under an instance). Rebuilt on that rule after the restructure, with one
mechanism for every target's call back into a class; its tests are what the rebuilt code passes.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `callNested` replies `9` on js, erlang and rust; so do its lambda, a third level down, an instance's function, and one handed to another inner actor. Tests: `__tests__/cam/rooted_addresses.test.js`. This ticket's own branch was not landed.
