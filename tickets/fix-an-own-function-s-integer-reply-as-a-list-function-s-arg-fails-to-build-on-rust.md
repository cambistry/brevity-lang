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
