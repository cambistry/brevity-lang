---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-bind-or-a-param-carries-a-type-nobody-wrote
---
# Fix: a bind or a param carries a type nobody wrote

Problem: a written `Actor` param is narrowed to the class it's given: `b` here is typed `Box`.

```brevity
Box = (n Integer) -> *{ @who = { return n } }
@pass = {
  bs = [Box(1), Box(2)]
  return List.map(bs, (b Actor) -> b.who())
}
```

Problem: `a` and `k` here are marked `declared`, though nothing wrote their types.

```brevity
two = () -> { return 1, k: "a" }
@go = {
  a, :k = two()
  return a, k: k
}
```

## Expect

1. **A written type is the slot's type, whatever it's given.** `b` is an `Actor`, `b.who()` an `Actor`'s
   call, with what follows; to treat it as a `Box`, write `(b Box)`, or `(b as Box)` to check as it runs.
   - The hints (src/typing.js, `lambdaReply` and `arg`: `p.typeEnc === undefined || p.typeEnc === 'Actor'`)
     apply to an untyped param only.
   - An untyped param no callee types is refused where it's written.
   - Name each generated difference, as `ty-is-the-one-type-field`'s gate did.
2. **`declared` stands only where the source wrote a type** (src/tree_contract.js). `typedAssign`
   (src/as_check.js) marks every bind it writes `declared: true`, the checks' own (`asraw1_r`) and a
   destructure's items included: it marks `typeInferred` unless a type was written, and what reads
   `declared` to mean "typed" reads `typedBind`.

Tests: `front` tests of `b`'s type, of the refused untyped param, and of the binds' print; the bind test
pinning the wrong print ("a bind the checks write") corrected.

## Decision (2026-12-29)

Expect 2's remedy (`typeInferred`, read through `typedBind`) predates 1edd4c627, "Every bind takes one
path" (2026-12-24), which removed `typedBind`: a bind's type is its binding's `ty`, and `declared` says
only that it was written, so an actor is asked for it (`$as`). The newest landed decision stands: a bind
whose type nothing wrote (a destructure's item, the checks' own binds) isn't marked `declared`, and no
`typedBind` comes back.

## Merged from

- `a-written-param-type-is-never-narrowed`
- `declared-marks-only-a-written-type-on-the-checks-binds`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).

## Done

On `t/every-name-and-call-has-its-type` (the parent's branch), commit "A written type is the slot's type, and
a destructure's item is declared only where written".

1. The typer's hints (src/typing.js, `lambdaReply` and `arg`) type an untyped param only, and `paramTy`
   no longer reads a hint over a written `Actor`. `b` is an `Actor`; `b.who()` is a send to its address,
   its reply tagged by its value. An untyped param no callee types was refused where it's written on
   `main` already ("Param 'x' of a lambda in '@go' needs a type: where it's passed gives none", tested in
   `__tests__/front/types/lambda_param_inference.front.test.js` and `functions/*.front.test.js`): nothing
   to add.
2. `typedAssign` (src/as_check.js) takes whether its type was written. A destructure's item typed by its
   slot (`a, :k = two()`) isn't `declared`; one written (`b Integer, :k Text = two()`) is, and so is the
   projected source bind, as it was.
   - Deferred: the checks' own binds (`asraw1_r`, a reply held whole; `asraw…_w`, a typed bind's raw
     reply) stay `declared`, and "a bind the checks write" keeps its print. Codegen reads `declared` there
     to ask the actor for the type (js `genBindStmt`'s as-clause path): dropping it off the whole-reply
     local alone turns 10 js tests red (`cam/`, `keywords/self_as`, `types/type_coercion`,
     `functions/function_value_rooted`), and off the raw local 13 more. A mark of the pass's apart from
     `declared`, with no behaviour change, is `a-bind-a-pass-makes-isn-t-declared` (To Do), which names
     these binds; noted there.

Tests: `__tests__/front/types/written_param_type.front.test.js` (`b Actor` stays, an untyped `b` takes
`Box`); "a destructure's items" in `__tests__/front/bind.front.test.js`.

### Probed

Compiled on js, erlang and rust (every shape compiles on all three, on both); run on js and erlang.
`main` is fa0ef06b6.

| Shape | `main` | branch |
|---|---|---|
| `(b Actor) -> b.who()` in `List.map`; typed `List[Integer]` result; `+ 1` on its call | `[1, 2]`; `[1, 2]`; `[2, 3]` | the same |
| `(b Actor)` in `List.filter` (`List[Actor]`) | 1 | 1 |
| `(b Actor)` in a named function, a bound lambda, a class's function | 3, 4, 5 | 3, 4, 5 |
| `(b Box)`, `(b)` untyped, `(b Anything)` in `List.map` | `[1, 2]` each | `[1, 2]` each |
| destructure of a call, untyped / typed; on an instance, untyped / typed; under a guard | `[1, { k: "a" }]` each | the same |

Gate (the 3,028 sources, against child 1): 2 differ, on each target, of one kind. A call on a param
written `Actor` is sent to its address (js `this.#send`, erlang `bv_held_send_`, rust `bv_held_send`), not
dispatched into `Box`'s class, and its reply is tagged by its value (`_bvTyOf(…)` where it was `"Text"`).
`List.filter`'s element tag is `*`, not `Box__pub` (`classes/instance_lists`,
`types/reply_harvested_reads`). The destructure's `declared` changes no output.

Not probed: rust at runtime (its outputs are named above, and its suite is green).
