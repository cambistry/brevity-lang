---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/855c51be3104936aeb77ae0c88e8b8209f4d318c
---
# Fix: a local bound without a type loses the type its value has

Dropping local type declarations across `kanban/bv` (2026-12-02), as style wants (infer where
the type is known), built with no error or warning in nearly every case, then failed at run time:
the declaration was doing work the inferred type should do. Found, each passing with the type
written and failing without:

1. **A reply bound and sent on.** `xs = Lines.lines(ls); return xs` in `@cards`
   (`kanban/bv/model/lists.bv`) replies with an error. Untyped, the binding compiles to
   `BvObject.one(…)`, the reply as it came; typed, to `_bvWireList` then `_bvAs`, decoded to the
   List. The reply's type is in the function's signature (`Lines.lines` gives `List[Text]`).
2. **A field of a typed value.** `slug = c.slug`, `c` a `Column` whose `slug` is `Text`, then
   `Lists.cards(slug)`: the receiver answers `unhandled`, as for a value of no known type
   (`kanban/bv/model/board.bv`, `arrange!`).
3. **Inside a `sub` handler.** `ns = tickets.names` fails in
   `sub tickets, (name Text, d TicketFile | null) -> { … }`, where the same line in `@read!`
   works (`kanban/bv/model/tickets.bv`). See also
   `fix-a-bare-zero-arity-call-is-not-a-call-in-some-places`: a handler body is lowered
   differently.
4. **A reply from the actor's own function, untyped:** an `Integer` (`n = shown`,
   `to = stepRow(…)`, `to = Carry.named(…)`) or a List (`rows = wrap(…)`) breaks the board's view
   tests; a `Text` or `Boolean` mostly doesn't. The generated code reads each as `BvObject.one(…)`
   with no decoding (`kanban/bv/__main__.bv`). So do a `Dir` entry's `write!` and `delete!`
   replies (`r = tickets[…].write!(…)`, `kanban/bv/model/tickets.bv`).
5. **A higher-order call's result doesn't build untyped:** `known = List.map(specs) (spec) -> {
   … Column(…) }`, `extra = List.sort(List.filter(…) …)`, `words = List.filter(…) (w) -> …`.
   The result's type is the lambda's, which is known. About 50 such sites in `kanban/bv`.
6. **A conversion that looks like a declaration.** `t Text = ls`, `ls` a `Lines` (a `Text`
   subtype), converts. That one is a real use of a type, not a lapse of inference; noted so it
   isn't mistaken for one.

Expected: a binding with no type takes its value's static type: a call's reply type from the
signature or the service doc, a field's from its type, the same in every body. Whatever a typed
binding does to decode or tag the value, an untyped one does too. Where the type can't be known,
a compile error or warning, never a silently different value.

`kanban/bv` keeps the declarations these cases need until this lands; drop them then. The
bisection that found them: each removal kept only if the board's tests stay green.
