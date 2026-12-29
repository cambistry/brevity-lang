---
created: 2026-12-27
---
# Fix: a local function's call as a stdlib arg isn't its value

Found building `the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (2026-12-27); `main`
alike.

Problem: a call of a function the program declares, given straight to a stdlib function as an arg,
reaches it as the call's reply, not its one value. js answers wrong without a word; erlang
errors. Bound first, it's right.

```brevity
bare = () -> {
  get = (k Text) -> Text.split(k, ",")
  return List.size(List.concat(get("1,2"), get("3")))   \ js 2, erlang error; expect 3
}
bound = () -> {
  get = (k Text) -> Text.split(k, ",")
  x List[Text] = get("1,2")
  y List[Text] = get("3")
  return List.size(List.concat(x, y))                    \ 3 on both, right
}
```

On js the arg is `BvObject.pack(await this.#_selfRead(…))`, with no `BvObject.one`: `List.concat`
walks the pack as a list. With a capture alike (a closure over a param, the param a Map cell or a
local). In the board, `List.contains(cardsOf("active"), d)` failed so, in `_bv_eq` on the pack's
missing `head`; the board binds each first. Not narrowed: which stdlib functions and which
callees (a file function, a closure) show it; `List.concat` and `List.contains` do.

Expect: such a call is its value as a stdlib arg on every target, with a runtime test of each
callee kind.

## Folded in: `a-local-lambda-s-call-passed-as-an-arg-is-not-its-value` (2026-12-29)

The same fault, in `List.index_of` and `List.contains`. Kept from it, to be tests too:

```brevity
keys = ["a", "b"]
@direct = (l Text) -> {
  keyOf = (x Text) -> Text.before(x, ":")
  at Integer = List.index_of(keys, keyOf(l))
  return at
}
```

Problem: `direct("b: 1")` replies `-1` on js and erlang, with `: Text` written on the lambda too, and
`List.contains(keys, keyOf(l))` replies `false`. `keyOf(l) == "b"` is right. Rust replies right
(2026-12-29).

Expect: `1` and `true` on every target.

## Closed (2026-12-29)

Merged into `a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch`.
