---
created: 2026-12-22
---
# `declared` marks only a written type

Follow-up from the review of `the-front-test-project`. notes/codegen-decides-nothing-2026-12-22.md
rule 2's carrier: one `Assign`, its `ty` always set and `declared` when written. Decided with the
user (2026-12-22): `declared` means a type was written in the source, nothing else.

The lowered tree marks more. `typeBind` (src/validate.js), called by `typeUntypedBinds` and by the
check at the bind (`INFERRED_BINDS`, a value typed `Anything`), sets `declared` on an untyped bind
it types, and marks it `typeInferred`:

```brevity
@go = {
  j = 2
  k = j + 1
  return k
}
```

| | printed (`printContract`) | `typeInferred` |
|---|---|---|
| `j = 2` | `j Integer` | no |
| `k = j + 1` | `k Integer declared` | yes |

The same in a handler, a private function, a class's function and a lambda body, on `main`.
`__tests__/front/bind.test.js` says "declared only where its type is written" and passes only
because its shapes avoid it. `a-bind-is-one-node-its-type-always-set`'s Done ("or given by a pass
as if written") is superseded.

## Work

- `typeBind` gives the type and leaves `declared` unset; whatever needs "typed by inference"
  reads `typeInferred` or the binding.
- Each codegen path chosen by `declared` (`declaredBind`; js `genTypedBindStmt`, erl `genLocals`,
  rs `handleTypedBind_*`, …, the inventory's rule 2) checked for a bind that leaves it: no
  behaviour change on any target, the full suite.
- `__tests__/front/bind.test.js`: `k = j + 1`, a call bind (`r = f(1)`), an `if` value, a tuple
  written out, undeclared, in a handler, a private function, a class's function, a lambda body
  and at file level; `n Integer = 1` declared in each.

The printer's form stands as `the-front-test-project` proposed it (`b Box`, no value), accepted
with it.
