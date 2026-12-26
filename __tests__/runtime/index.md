# Runtime

LLM orientation: this directory covers runtime support behavior, especially value equality and bang-method validation.

## Equality

`_bv_eq` implements Brevity value equality:

- integers compare across `BigInt` and whole `Number` values
- text compares by string value
- booleans compare by boolean value
- `null` equals `null`
- decimals compare by numeric decimal value, so `1.0` equals `1.00`
- lists compare recursively and structurally
- tagged type values compare by tag and fields
- actor references and unknown opaque values compare by identity

Tagged values with different tags are unequal even if their fields match.

## Bang Validation

Bang method form is valid only on receiver cells when the method returns the same type family:

```brevity
t *Text = "hello"
t.reverse!
```

Functional bang calls are rejected:

```brevity
Text.upper!(t)
```

Bang methods that return non-self types are rejected, such as size or contains forms.

## Test Files

Also tested here, each file by its first `describe`:

- [`bang_validation.test.js`](bang_validation.test.js): bang form on receiver ref: same-type-return rule (Text)
- [`equality.test.js`](equality.test.js): _bv_eq — Integer (BigInt + cross-type Number)

## LLM Rules

- Use bang methods only on `*Type` receiver cells.
- Use pure method calls for non-mutating results.
- Treat actor references as identity values for equality.
