---
created: 2026-12-23
---
# Fix: a service call's args aren't checked against its document

Found probing `validate-s-body-checks-read-ty`; the same on `main` (1567994ec).

Problem: a call to a dependency's function compiles whatever its args' types, on every target,
whether the type comes from a document (`options.remotes`) or a coercion:

```brevity
use E = "./e" as {
  echo (Text) -> (Text)
}
@f = () -> E.echo(5)
@g = (k Integer) -> E.echo(k)
```

Both compile. By contrast, a local function's call, a class's constructor and a constructor
profile's are refused for the same mismatch ("'C()' constructor positional arg 1: 'Text' is not
assignable to 'Integer'").

The check exists (`validateRemoteCall` / `validateLoweredCall` → `matchRemoteSigs` in
`src/validate.js`): find why its args' types aren't judged, or why it isn't reached for these
calls.

Expect: each case above a compile error naming the arg and both types, as a local call's is; a
`front` test for each; the reply-shape report no row worse.

## Closed (2026-12-29)

Merged into `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`.
