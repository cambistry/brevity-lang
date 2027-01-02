---
created: 2026-12-31
branch: t/fix-a-local-writer-replied-as-a-value-goes-out-with-no-address-on-js-and-erlang
---
# Fix: a local writer replied as a value goes out with no address on js and erlang

From the review of `a-local-named-function-s-type-settles-its-writes` (2026-12-31). On `main` (748ed2e87)
and `t/every-name-and-call-has-its-type-the-rest` alike.

Problem: a handler's local function that writes the body's cell, replied by reference.

```brevity
@local = (k Integer) -> {
  g = (x Integer) -> x + k
  return &g
}
@localW! = {
  m *Integer = 0
  g! = () -> { m <- 1 }
  return &g!
}
```

```
→ { id: '1', op: { local: 2 }, ty: 'Integer', fr: 'c' }
← { id: '1', re: '#<:local:g:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' }   every target, right
→ { id: '2', op: 'localW!', fr: 'c' }
js      ← { id: '2', ty: ['%f', { re: ['Actor'], writes: true }], to: 'c' }                 no re
erlang  ← { id: '2', re: null, ty: ['%f', { re: ['Actor'], writes: true }], to: 'c' }
rust    ← { id: '2', re: '#<:localW!:g!>', ty: ['%f', { re: ['Actor'], writes: true }], to: 'c' }
```

Expect: `re: '#<:localW!:g!>'` on every target, as rust replies.

Tests: a runtime test, every target, in `__tests__/functions/function_value_writes.test.js`.

## Done

- **Cause:** js and erlang made a lambda that sets a cell of the body it's written in an inline closure (js `lambdaUsesOuterRefs` → `genClosureBind`, erlang `erlLambdaUsesOuterRefs` → `genFunctionLiteral`), with no arm at its site. Replied, the closure has no address: js dropped it, erlang sent `null`. rust lifts it, the cell in the actor's refs.
- **Fix:** such a lambda is lifted on both, as the front end already addresses it (src/captures.js: one that keeps only cells keeps its site's address). js: `lambdaUsesOuterRefs` takes the lambda's `by: 'cell'` captures as cells of its own (`bodyCells`) at a named bind, so its arm keeps their boxes as captures, still live. erlang: the bind passes the body's cells (`stmtCtx.refVars`), the gate's existing parameter for the same case in a call's args.
- **Structure:** no new decision: the address is the front end's (`at`, `perConstruction`); each target's gate is its own way to run a construction. Both gates are still form-walks, a per-target copy `codegen-decides-nothing` lists; this narrows them, doesn't add one. Calls of an inline lambda (an arg, a call's callee) still take the closure path.
- **Test:** `__tests__/functions/function_value_writes.test.js` (new, as the ticket names): `@local`'s reply, `@localW!`'s reply and a call at its address (`re: '#<:>', ty: '*'`, as rust answers), and `@inBody`, two in-body calls of the lifted writer (`4`). 12 pass on js, erlang, rust and browser, shuffled. js 5139 and erlang 5139 in full, shuffled.

### Probed (main | branch)

| step | target | main | branch |
|---|---|---|---|
| `localW!` | js | `ty` with no `re` | `re: '#<:localW!:g!>'` |
| `localW!` | erlang | `re: null` | `re: '#<:localW!:g!>'` |
| `localW!` | rust | `re: '#<:localW!:g!>'` | the same |
| `g!` at `:localW!:g!` | js | `ex: { 'g!': 'unhandled' }` | `re: '#<:>', ty: '*'` |
| `g!` at `:localW!:g!` | erlang | not probed | `re: '#<:>', ty: '*'` |
| `g!` at `:localW!:g!` | rust | `re: '#<:>', ty: '*'` | the same |
| `inBody` | every target | js `4`; erlang, rust not probed | `4` |
