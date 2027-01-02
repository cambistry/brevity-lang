---
created: 2027-01-01
branch: t/fix-an-own-function-s-integer-reply-as-a-list-function-s-arg-fails-to-build-on-rust
---
# Fix: an own function's Integer reply as a List function's arg fails to build on rust

Problem: on rust, a call of the actor's own function that replies an Integer, given as a List function's arg, doesn't build:

```brevity
xs *List[Integer] = [1]
twice = (n Integer) : Integer -> n * 2
@go = (n Integer) : Integer -> List.size(List.append(xs, twice(n)))
```

`error[E0308]: mismatched types … expected &Value, found &BigInt`. The call is hoisted as a send operand into `let _pvfn_0: BigInt`, and the arg then reads it as a reply (`bv_to_bigint(&bv_as(&BvObject::pack(&_pvfn_0).one(), …))`). A Text reply in an interpolation (`"#{name(n)}"`) builds. Found by `fix-a-list-s-append-copies-the-whole-list`, on `main` as on its branch.

Expect: an own function's call builds and gives its value as any arg of a List function, on rust as on js and erlang, with a test through `append`, `contains` and `index_of`.

## Done

- **The cause:** the rust handler's precompute (`src/codegen/rust/handlers.js`, both walks) computes a call of the actor's own function ahead of the handler's reply.
  - It converted the reply to the type the walk was handed down, the handler's reply type. For `List.contains(xs, twice(n) - 1)`, that's a Boolean.
  - It marked the result as a Value unless that conversion was a no-op, so a List function's arg read an already-converted local as a reply (`BvObject::pack(&_pvfn_0)`).
- **The fix:** the call converts to its own type (`heldTy(expr)`) and is marked a local of that type (`markPrecomputed`'s `nativeTy`). The expression it stands in converts it further, as it would a bound local.
- **Test:** `__tests__/functions/own_call_as_built_in_arg.test.js` gains `go`, `has` and `found`: `List.append`, `List.contains` in arithmetic under a Boolean reply, and `List.index_of`. It passes on js, erlang, rust and browser.

### Probed

| target | main | branch |
|---|---|---|
| rust | the script doesn't build (E0308, then E0369 for `twice(n) - 1` as a Boolean) | 2, true, 1, 10 |
| js, erlang | 2, true, 1, 10 | the same |
