---
created: 2026-12-19
blocked: paused
---
# A call through a function value of an actor nested in an inner actor errors on js and erlang

Follow-up of `an-in-file-request-s-fr-is-rooted-at-the-file` (accepted 2026-12-19,
`notes/addresses-are-rooted-at-the-file-2026-12-19.md`). That branch writes an inner actor's or an
instance's function value at its root path and routes a call through it to that actor. One level
further in, the value is written right but the call doesn't reach it:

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

| | `nested` | `callNested` |
|---|---|---|
| js, that branch | `#<:~Outer:~Inner:~g>` | `ex: error` |
| erlang, that branch | `#<:~Outer:~Inner:~g>` | `ex: error` |
| rust, that branch | `#<:~Outer:~Inner:~g>` | `9` |
| js, `main` | `#<:~g>` | `ex: error` |

## Want

- `callNested` replies `9` on every target, with a runtime test beside
  `__tests__/cam/rooted_addresses.test.js`; an instance inside an inner actor checked the same.
