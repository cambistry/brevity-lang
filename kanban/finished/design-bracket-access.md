---
created: 2026-11-29
---
# Brackets: `[key]` on a type, `@[key]` on an actor

Design: `notes/bracket-access-2026-11-30.md` (settled 2026-11-30). A Dir's `[]` is
`dir-of-c-is-a-keyed-collection-of-files`'s; the rest stands on its own.

```brevity
type Collection(List[Text]) {
  [i Integer] = (c) -> Text? { … }
  set [i Integer] = (c, v Text) -> Collection { … }
}

C = *{
  @[key Text] = { … }
  set @[key Text] = (v Text) { … }
}
```

Want:

- **A type's `[key]` and `set [key]`:** `c[k]` reads through `[key]`; on a cell, `c[k] <- v` is
  get, `set [key]`, write; chains through an entry by the view-chain rules. Several key types as
  a clause list (`<<`). A missing key reads `null`.
- **An actor's `@[key]`, `[key]`, `#[key]` and `set @[key]`:** `c[k]` builds the address
  `c:[k]` and sends nothing; a read sends `$get` there, `<-` `$set`, `sub` `$sub`, answered by
  those handlers. Sigils as for any handler.
- **List's `[]`:** an Integer index from 0; out of range reads `null`.
- **Errors:** `c[k]` on a type or actor with no `[]`; `c[k] <- v` with no `set [key]`; a type's
  `as List[…]` isn't read through by `[]`.

js, erlang and rust, with tests for each form and each error.

Later: List and Map element writes, `[]` through a view, several keys (`m[r, c]`), and when an
actor's entry is subscribable.


## Decision (2026-12-01)

The note's entries use two forms that don't exist yet: `T?` (`investigate-nullable-type-suffix`)
and a return type in the header. Neither is waited on: a missing key's result is typed
`T | null`, and an entry is written without a header return type
(`[i Integer] = (c) -> …`, `set [i Integer] = (c, v Text) { … }`).
