# A layer's call addresses — 2026-12-28

Decided with the user, for `the-call-predicates-over-to-are-shared-by-every-target`. How the
lowered tree's `to` states a call made in a layered actor (a class block that extends another,
an instance layer). It builds on notes/wire-extend-and-as-2026-11-20.md, which stands, and
replaces that ticket's earlier decision that a base layer's call is
`{ kind: 'static', name, owner: L }` for every inherited name. Good for now: the overhaul of
actor overloads, still to come, may restate it.

## The model

`B = A ^ { … }` is an overload of actors, `(B's own layer, A)`. What is messaged is B. A name
B's own layer doesn't have falls down the overload to A, which answers it. Each layer is an
actor of its own, and protected commerce between them is the wire's (`$extend`, `as`, `~`
names accepted only from a recorded extender).

- **`base::h()` skips B's own layer.** It goes to A directly, or to A's own overload when A has
  bases, as a delegated call (`as: B`). `self` stays B, as with `super` in Java, C# or
  Python: A's code, running for B, reaches B's overrides (the template-method pattern of
  notes/class-scope-and-inheritance-2026-11-16.md).
- **A as itself is an outside call** on an A that is held, and reaches only its public face
  (`t.h()` is refused when `h` is protected). Only there is A's code run with A as `self`.

```js
{ op: { '$extend': { block: ['~count'] } }, to: ':A', from: ':B' }   // once B's block is built
{ op: '~h', to: ':A', from: ':B', as: ':B' }                       // base::h(), or an h B lacks
{ op: '$get', to: ':B:~count', from: ':A' }                        // A, running for B: B's count
{ op: '$get', to: ':A:~shared', from: ':B' }                       // a cell B lacks: no code, no as
```

## The tree

| Call, in a layer | `to` |
|---|---|
| a name of the layer's own | `{ kind: 'self' }` |
| a name a lower layer answers (`f()`, `shared`) | `{ kind: 'self' }`; which layer answers is in the actor's `forwards: [{ op, owner, ty }]`, contracted, decided once |
| `base::h()`, `base::total`, `base.pub()` | `{ kind: 'static', name, owner: A, base: true }` |
| in A's code, a name an extender may override | `{ kind: 'self', name, late: true }`: resolved through the `as` table at run time, an override a callback to `from` |
| an enclosing actor's name (unchanged) | `{ kind: 'static', name, owner, up }`, up the creation chain |

- `base: true` is what tells a base call from an enclosing one: both carry an owner, and they
  are delivered differently (to a layer, with `as`; up the creation chain). No target looks up
  which an owner is.
- `outerBase`, `outerClass`, `inheritedFrom`, `outerSelf`, `ctxCell`, `forwardFns`,
  `inheritedOwners` and `inheritedTys` leave the codegens' reads: what they said is in `to`
  and `forwards`.

## Open

- The actor-overload overhaul: whether a lower layer's name is sent to B and forwarded, or
  sent to the answering layer at once, as now (`forwards` lets either be lowered once).
