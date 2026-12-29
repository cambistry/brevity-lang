---
created: 2026-12-29
---
# Fix: two function values share an address, or one has none

Problem: a lambda in an inherited function has no arm in the subclass. js and erlang refuse it ("a function
value with no row in the arm table (:inLambda:f)"); rust replies `"box"`, right.

```brevity
Box = (n Integer) -> *{
  @who = { return "box" }
  @inLambda = { f = () -> Box(n + 1); c = f(); return c.who() }
}
Sub = Box ^ (n Integer) -> *{
  super(n)
  @who = { return "sub" }
}
@go = { s = Sub(1); return s.inLambda() }
```

Problem: a function reading only its own cell takes a lambda's number. `@ns` calls `placed`'s arm, and
replies `[{ name: 'N', slug: 'ax' }]` on js and erlang, `'N'` on rust; expect `['N']`.

```brevity
term Column(slug: Text, name: Text)
known = () -> List.map(["ax"]) (spec Text) -> { Column(slug: spec, name: "N") }
placed = () -> {
  seen *List[Text] = []
  return List.map(known()) (c Column) -> {
    seen <- List.concat(seen, ["y"])
    c
  }
}
ns List[Text] = List.map(known()) (c Column) -> { c.name }
@ns = () -> ns
```

Problem: a capturing lambda in an indexed call errors on js and erlang; rust replies `5`, right.

```brevity
@idx = { n = 4; return List.map([1], (y Integer) -> y + n)[0] }
```

Problem: an overload's clauses, made twice at one site, share their captures. After `make!(10, 0)` and
`make!(20, 1)`, `callA` replies `21` on every target; expect `11`.

```brevity
term H(fn: (Integer) -> (Integer))
L = () -> *{
  h *H = H(fn: (x Integer) -> 0)
  @keep! = (f (Integer) -> (Integer)) -> { h <- H(fn: f) }
  @later = { return h.fn(1) }
}
la = L()
lb = L()
@make! = (n Integer, slot Integer) -> {
  g = (x Integer) -> x + n
  g << (t Text) -> n
  if (slot == 0) { la.keep!(&g) } else { lb.keep!(&g) }
}
@callA = { return la.later() }
@callB = { return lb.later() }
```

## Expect

1. **A lambda has a row for each actor its function is inherited into** (src/fn_arms.js): `"box"`, and with
   `class(n + 1)` in the lambda, `"sub"`.
2. **A function's own cells are not captured state,** so it's no reactive closure
   (`assignClosureAddresses`, `hasRefRead`, src/extract_passes.js). And whatever is numbered, two arms never
   share a name: closures and lambdas have one count.
3. **`@idx` replies `5`.** The cause isn't known; without the capture, or bound first, it's right.
4. **Each construction of an overload is its own,** its id in its address, as a closure's is (decided
   2026-12-19; `closures-from-one-site-share-their-captures`, landed). `settleClauseCalls` (src/parser.js)
   lifts it to `~__clauses0`, its captures in one set of the actor's cells per site (`liftOverload`'s
   `stores`): the bind's stores become one construction, and a clause reads the one its address names, by
   the per-construction store that ticket built.

Tests: a runtime test of each on every target, 4's in
`__tests__/functions/closures_per_construction.test.js`; a `front` test that no two arms share a name.

## Merged from

- `a-lambda-in-an-inherited-function-has-no-arm-row`
- `a-function-reading-only-its-own-cell-is-numbered-as-a-closure`
- `a-capturing-lambda-in-an-indexed-call-errors-on-js`
- `an-overload-s-clauses-from-one-site-share-their-captures`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
