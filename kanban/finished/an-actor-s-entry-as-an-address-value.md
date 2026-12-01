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

## Decision (2026-12-01)

- **Held and passed by a grant, as a cell is.** `f(*c[k])` grants the entry to a `(x *Text)`
  param and `f(&c[k])` grants it read-only to `(x &Text)`, as `f(*n)` grants a cell. Inside,
  reading `x` sends `$get` to the entry's address, `x <- v` sends `$set` and `sub x` sends
  `$sub`. No new binding form: `c[k]` used in place still reads, writes and subscribes.
- **`sub` updates after `set @[key]`.** `$sub` to `c:[k]` registers the subscriber, and the
  first reply is the entry read by `@[key]`. When the actor's `set @[key]` runs for that key,
  it reads the entry again with `@[key]` and sends it to that key's subscribers. A change by any
  other path sends nothing until `investigate-subscribability-as-a-function-property` settles
  which entries are subscribable.
- `c[k]` works on any actor held as a value (an actor-typed param or cell), sending on the wire;
  with no class known, the entry's handlers aren't checked at compile time.

## Decision (2026-12-01, later)

- Granting an entry (`f(*c[k])`, `f(&c[k])`) is split to `ref-params-hold-an-address`: a ref
  param shares a cell in process, where the model has get and set be messages. Until it lands,
  both grants are compile errors.
- A function subscribing to an entry of its param (`sub a[k]`) is refused, as subscribing to
  the param is (and to its members, `sub a.val`).
