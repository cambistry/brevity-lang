---
created: 2026-12-17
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
