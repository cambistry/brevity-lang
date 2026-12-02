---
created: 2026-12-01
---
# Fix: a named destructure of a scalar compiles

Found in `consolidate-runtime-test-fixtures-phase-2-hand-merge` (a mutation-test mutant). On `main`:

```brevity
@go = {
  x Integer = 1 + 2
  :value Integer = x + 1
  return :value
}
```

compiles: `:value` is destructured from an Integer, which has no field `value`. Silent acceptance.

Want: a named destructure (`:name`, `key: name`) of a value whose type is known to be a scalar
or a List is a compile error naming the field it hasn't, on every target, with a test.
