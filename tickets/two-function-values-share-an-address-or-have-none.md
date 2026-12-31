---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/two-function-values-share-an-address-or-have-none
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

## Done

On `t/a-function-value-reaches-the-function-it-names`, this child's commit, on `main` 45ea535e2.

1. **An inherited lambda has its row in each class that inherits it** (src/fn_arms.js `nameFnArms`). A
   copy of a function, a subclass's or a base's view of its parent's, is named for the one written
   (src/super_calls.js `writtenAs`, a WeakMap, read by src/codegen/send_scopes.js `lambdaIdent`). Erlang
   writes a lambda's handler once for each class (`emitted`) and looks for a class's own from
   `ctx.lambdaFrom` (erlang/types.js `erlClassHandler`).
2. **A function reading only its own cell is no closure** (src/extract_passes.js `readsActorCell`
   replaces `hasRefRead`). Closures and lambdas at an actor's level have one count (`actorLevel`), and
   holes stay out of it, since they're numbered at their address. An untyped bind keeps its inferred type
   (src/type_namespaces.js).
3. **`@idx` replies `5`**, fixed along with 1 and 2.
4. **Each value of an overload whose captures are in cells is a construction.** The parser marks the
   value `constructs` (the cells), the clauses `constructedCells`, and each clause's read of one
   `fromConstruction` (src/parser.js `liftOverload`, `markConstructed`; all in the contract). Every
   target makes the value a construction (js `#_capNew`, erlang `bv_cap_new_`, rust `bv_cap_new`) and
   answers it at its id only. A clause reads the construction a call reached it by: js its dispatch's
   `_capSet`, erlang `bv_cap_kept_` from the note taken once before the clauses are tried, rust
   `bv_cap_kept` from `bv_cap_note()`. The value has its id in its address (`#<:out:@0:1>`), so
   `lambda_value.test.js`'s overload moves to `:overloadCaptures:@0:1`.

Tests:
- `__tests__/classes/inherited_lambda.test.js`
- `__tests__/functions/lambda_arms.test.js`
- the overload describe in `__tests__/functions/closures_per_construction.test.js`
- front: `each arm its own name` in `addresses/fn_arms.front.test.js`, and
  `functions/overload_constructions.front.test.js`

Probed, main 45ea535e2 → branch:

| case | js | erlang | rust |
|---|---|---|---|
| 1 `@go` | no row (:inLambda:f) → `"box"` | no row → `"box"` | `"box"` → `"box"` |
| 1, no `super` | `"box"` → `"box"` | hangs → `"box"` | `"box"` → `"box"` |
| 2 `@ns` | `[{name:'N',slug:'ax'}]` → `"N"` | same → `"N"` | `"N"` → `"N"` |
| 3 `@idx` | error → `5` | error → `5` | `5` → `5` |
| 4 `callA` | `21` → `11` | `21` → `11` | `21` → `11` |

A group overload bound to a typed local (`g (Integer) -> (Integer) = (0 -> n, (x Integer) -> x + n)`) and
given as a value still refuses ("reads 'n' of the function it's in"); that refusal is `asValue`'s for an
overload whose captures aren't in cells, and this child leaves it.

## Sent back from review (2026-12-30)

Reviewed at 08223cf3a. The ticket's cases pass; a construction's capture read fails outside the file
actor's straight-line clause.

```brevity
term H(fn: (Integer) -> (Integer))
L = () -> *{
  h *H = H(fn: (x Integer) -> 0)
  @keep! = (n Integer) -> {
    g = (x Integer) -> x + n
    g << (t Text) -> n
    h <- H(fn: &g)
  }
  @later = { return h.fn(1) }
}
la = L()
lb = L()
@classKeep! = { la.keep!(10); lb.keep!(20) }
@classLater = { return la.later(), lb.later() }
@nest = (n Integer) -> {
  g = (x Integer) -> List.map([x], (y Integer) -> y + n)
  g << (t Text) -> [n]
  return ap(&g, 1)
}
```

| Shape | main | branch |
|---|---|---|
| `classLater`, an overload site in a class's handler | `[11, 21]` js, erlang, rust | js right; erlang: "variable 'CapRun_' is unbound"; rust: "cannot find value `_cap_run`" |
| `nest(2)`, a lambda in a clause reading the capture | 3 everywhere | js 3; erlang: `CapRun_` unbound (`handle_op(<<"nest:@0:@0">>…)`) |
| the `[n]` clause, a capture in a typed position | right | rust: `bv_bigint_to_value(&self.bv_cap_kept(…))`, expected `&BigInt`, found `&Value` |

The class's clauses read `CapRun_` / `_cap_run`, but only the file's dispatch binds them
(`genDispatch`, `genRustPublicFnCode`). Structure: "a site whose overload value is a construction
answers only at a construction's path" is computed in three codegens (js `classes.js`, erlang and
rust `program.js` `capSites`: `lambdaArmRows(…, perConstruction ∪ constructedCells)`).

1. Bind the construction's run note in a class's clauses, on erlang and rust.
2. Reach it in a lambda nested in a clause on erlang, or don't mark reads there (`markConstructed`).
3. Type rust's `bv_cap_kept` read as its slot is.
4. Lower the `capSites` set into the front end: one mark, read by each target.
5. The three shapes in `closures_per_construction.test.js`, every target.

## Done again (2026-12-30)

A fixup of this child's commit on `t/a-function-value-reaches-the-function-it-names` (40acbc37b),
the branch rebased on `main` 748ed2e87.

1. **A class's clauses read their construction, on erlang and rust.** Erlang holds the run note
   around every overload group whose value is a construction, the file's and a class's alike
   (`capRun`, src/codegen/erlang/program.js), the one held before put back after, and a capture's
   read takes it there (`bv_cap_kept_(get(bv_cap_run_), …)`, no `CapRun_` variable). Rust takes the
   note at a class's clause body's start, as the file's does (`genRustChildPublicFnCode`).
2. **A lambda in a clause reads it too** (erlang), the read taking the held note as the lambda runs
   in the clause.
3. **Rust types the read as a Value** where a slot takes one: a List's element (`rustAsValue`) and
   `givesValue` both know a `fromConstruction` read for what it is.
4. **Decided once.** The front end marks each function answered only at a construction's own path
   (`construction`, src/captures.js: a closure each of whose constructions is its own, and an
   overload clause whose value is a construction), contracted on `Function` and `FunctionDecl`;
   `constructionRows` (src/codegen/send_scopes.js) reads it, and js, erlang and rust take their
   sites from it in place of their three unions.
5. Tests: `classLater` and `nest` in `closures_per_construction.test.js`'s overload describe, every
   target; `front`: the mark on each clause and closure (`overload_constructions`, `captures`,
   `fn_arms`, `guard_order`, the contract).

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| `classKeep!`, then `classLater` | `[11, 21]` | `[11, 21]` | `[11, 21]` | `[11, 21]` |
| `nest(2)`: `ap(&g, 1)`, `g("a")` (the `[n]` clause) | `[3, 2]` | the same | the same | the same |
| `closures_per_construction` whole (10) | pass | pass | pass | pass |
| closure, lambda, overload and clause tests (716 off js) | | pass | pass | pass |
