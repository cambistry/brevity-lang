---
created: 2026-12-01
---
# An actor's entry as an address value

From `design-bracket-access`. The note (`notes/bracket-access-2026-11-30.md`, "On an actor")
has `c[k]` on an actor build the entry's address, `c:[k]`, and send nothing: using it sends
what a cell gets. As built, `c[k]` is read at once (`$get` through `@[key]`) and `c[k] <- v`
writes (`set @[key]`). It works only on an actor this one made (`c = C()`).

Split from `design-bracket-access`, whose Want this is.

Want: `c[k]` as an address value that can be held and passed, read and written later, and
`c[k]` on any actor held as a value (an address-typed param or cell), sending `$get`/`$set`
to `…:[k]` on the wire. `sub c[k]` sends `$sub` there: in `design-bracket-access` it is a
compile error ("subscribing to an entry isn't supported"). Which entries are subscribable, and
when an update goes out, follows `investigate-subscribability-as-a-function-property`.

A lead: a `*T` param holds a cell's address, read with `$get` and written with `$set`, so
`c[k]` may be the entry's address typed as such a reference (`*Text` with a `set @[…]`,
`&Text` without).
