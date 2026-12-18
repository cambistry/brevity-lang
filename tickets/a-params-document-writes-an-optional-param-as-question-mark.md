---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-params-document-writes-an-optional-param-as-question-mark
---
# A params document writes an optional param as `? T`

Found by `documentation-prose-accuracy` (2026-12-17), confirmed on `main` (d3d4e758).
`formatParam` (`index.js:18`) writes a dependency's constructor param that has a default, or is
optional, with a `? ` prefix:

```js
const opt = (param.defaultValue || param.optional) ? '? ' : '';
```

So a `use … as *(…)` profile's params show as `? Integer` / `? n: Integer` in the params
document. `notes/optional-params-2026-12-04.md` replaced the `? ` slot prefix: a type shows an
optional param bracketed, `(Integer, [Integer])`, `(req: Boolean, [opt: Text])`, a positional
group filled from the left.

## Want

- The params document writes optional constructor params bracketed, as the note says.
- A test of the params document for a profile with an optional positional and an optional named
  param.

## Done

- `index.js` `formatParam`: a constructor param's entry is its text and whether it's named and
  optional; the profile's params are shown in the one shape, the optional groups bracketed,
  `*(Integer, [Integer, Integer], a: Integer, [b: Text])`, by `bracketOptional`
  (src/type_enc.js), the grouping a function type's args already used (`showFields`, which now
  calls it).
- Test: `__tests__/services/dependency_injection.test.js`, "a class profile's optional params
  are bracketed, a group of each kind".

Filed: `a-class-profile-s-bare-positional-type-is-read-as-a-param-name` (Exterminate).

### Probed

The params document, `main` (6810718d) beside the branch:

| Profile | `main` | branch |
|---|---|---|
| `*(n Integer, m Integer = 2, a: Integer, b: Text = "x")` | `*(Integer, ? Integer, a: Integer, ? b: Text)` | `*(Integer, [Integer], a: Integer, [b: Text])` |
| `*(a: Integer, b: Text?)` | `*(a: Integer, b: Text \| null)` | the same |
| `*(Integer, Integer = 2, …)` (a bare type first) | `*(Anything, ? Integer, …)` | `*(Anything, [Integer], …)`: filed above |

No codegen reads the params document; not run on a target.
