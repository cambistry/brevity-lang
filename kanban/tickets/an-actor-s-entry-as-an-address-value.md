---
created: 2026-12-01
---
# An actor's entry as an address value

From `design-bracket-access`. The note (`notes/bracket-access-2026-11-30.md`, "On an actor")
has `c[k]` on an actor build the entry's address, `c:[k]`, and send nothing: using it sends
what a cell gets. As built, `c[k]` is read at once (`$get` through `@[key]`) and `c[k] <- v`
writes (`set @[key]`). It works only on an actor this one made (`c = C()`).

Want: `c[k]` as an address value that can be held and passed, read and written later, and
`c[k]` on any actor held as a value (an address-typed param or cell), sending `$get`/`$set`
to `…:[k]` on the wire. Subscribing to an entry is a separate question (`$sub`, when an entry
is subscribable).
