---
created: 2026-12-22
---
# Codegen's refusals are the front end's

Follow-up of `compile-errors-are-front-tests`: a refusal is a front-end rule
(notes/front-end-tests-2026-12-22.md decision 5), and these are decided in codegen, so their tests
stay on the targets:

| Refusal | Where it's decided | Tests |
|---|---|---|
| `Param defaults form a cycle: a → b → a` | `src/param_defaults.js` `orderParamsForDefaults`, called by each codegen (and `super_calls`) | `functions/params.test.js`, `classes/delimited_form.test.js` "defaults that name each other are an error" |
| `A declared actor as a value outside the actor that declares it requires a fileName` | `src/codegen/wire_labels.js:70` | `classes/actor_value.test.js` "outside the actor that declares it, it needs a fileName", `self/self_class.test.js` "class as a value without fileName fails to compile" |
| `Cannot set 'x' — only 'ref' variables and actor references support '<-'` | js `src/codegen/javascript/statements.js:1017`, rust `src/codegen/rust/statements.js:2375`, each its own; erlang's in-process `compile` emits the source, and the erlang project's run refuses it elsewhere | `operators/set.test.js` "non-ref scalar — set is compile error", `operators/ref.test.js` "put to non-ref → compile error" |

## Want

- Each refused in the front end, once: the cycle where the params are checked, the `fileName` where
  the address is lowered, `<-` where names resolve (the binding says what it is).
- The tests moved to `front`, each with its source and expected error; the per-target throws gone.
