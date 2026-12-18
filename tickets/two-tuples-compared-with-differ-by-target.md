---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/two-tuples-compared-with-differ-by-target
---
# Two tuples compared with `==` differ by target

Found readying `overloads-are-tuples-a-the-paren-syntax`; `main` (24f74135) does the same.

```
@boundEq = (n Integer) -> {
  a = (n, 2)
  b = (n, 2)
  return a == b
}
```

`op: [[1], 'boundEq']`: js `re: false`, erlang `re: true`, rust doesn't build
(`binary operation == cannot be applied to type BvObject`). `return () == ()` on the branch: the
same three. `(1, 2) == (1, 2)` written in place is a parse error ("Expected RBRACE, got EQ").

Done when: `==` and `!=` on two tuples compare them by their values on every target, or are
refused, by the user's word; runtime tests on every target.

## Decided (2026-12-18, a default the language settles)

- **Two tuples compare by their values,** as two Lists and two terms already do on every target
  (and as erlang did tuples): positional values in order, named ones by key.
  `notes/object-model-2026-12-02.md` reads equality as the values' ("A canonical order makes
  equality, printing and the wire the same on every target"). Refusing `==` on tuples would make
  them the one value kind that can't be compared.

## Done

- js (`src/codegen/javascript/runtime/equality.js` `_bv_eq`): a tuple held packed is equal to
  another by its positional values in order and its named ones by key; it compared by identity
  (`false` for two tuples of the same values).
- rust (`src/codegen/rust/types.js`): `BvObject` and `BvNamed` derive equality (the named entries
  are held sorted, so it's by key); `==` on two didn't build.
- `(1, 2) == (1, 2)` written in place and `() == ()` compile on `main` now (the ticket's parse
  error is gone); both are in the test.
- Test: `__tests__/operators/equality.test.js`, "== and != on tuples", every target: bound, in
  place, a named value differing (`==` and `!=`), two empty tuples.

### Probed

js, erlang and rust, `main` (11e08511) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| `a = (n, 2)`, `b = (n, 2)`, `a == b` | js `false`; erlang `true`; rust no build | `true`, all three |
| `(n, k: "x") != (n, k: "y")` | js `true` (identity); erlang `true`; rust no build | `true`, all three |
| `[n, 2] == [n, 2]` | `true`, js and erlang; rust no build (the same script) | `true`, all three |
| `P(n, k: "x") == P(n, k: "x")` | `true`, js and erlang; rust no build (the same script) | `true`, all three |
| `(n, 2) == (1, 2)` in place, `() == ()` | compiles | `true`/`false`, `true`, all three |

Not probed: a tuple compared with a term of the same values (`P(1, 2) == (1, 2)`).
