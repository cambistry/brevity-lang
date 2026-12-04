---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/535e50da7590637c76d56ee10fcc6b3bea945ade
---
# A one-value bind short of its value should name it

From `a-destructure-short-of-values-is-a-runtime-error`, which names the slot a destructure can't
fill (`'c': the destructure got 2 values for 3`, `'c': no field c to destructure`) on every target.

A one-value bind (`r = b.named()`, `a Integer = fn(5)`) taking a reply with no positional value,
or with two, still fails with a bare `ex: { op: 'error' }` on every target. js has a message
(`'r' requires exactly 1 positional return value, got 0`) it doesn't send; erlang's
`bv_object_one` and rust's `BvObject::one` have no name to give.

Want: the same message, `'r': the destructure got 0 values for 1`, on every target. Rust needs
the bind's name where `one()` fails (an inlined lambda's body sits between). Tests to update:
`functions/return.test.js` (arityError), `lineal_form` (testTooMany), `return_shapes` (named),
`higher_order` (twoValues, namedValue), `remote_call_binds` (three), `type_coercion` (soleNamed,
soleOfTwo). A bind through `as` names the bind as written, not its `asraw<n>_` temporary.
