---
created: 2026-11-30
---
# The tests of `as` in a construction's arg should tell a rendering apart

Follow-up to `an-as-in-a-type-construction-s-arg-is-checked` (`e6c73641`), from review.

Today: in `__tests__/keywords/as_in_args.test.js`, "renders the value as the field's type" passes
with the fix removed (checked 2026-11-30, js): `7.0 as Integer` and the unrendered `7.0` are the
same on the wire. The other two tests of that describe do fail without it. Only the named form of a
construction is checked at run time; the positional one is rejected at compile time for `Text as
Integer` (probed), but nothing runs it.

Expect:

- The rendering test uses a value whose wire form changes when it's rendered, e.g. a Text
  field given `k as Text` from `k Integer`: `"7"` rendered, `7` not.
- A positional construction, `P(k as Integer)`, is checked at run time too.

Done when each new test fails with the `TypeConstruction` case removed from `hoistArgAs`
(`src/validate.js`), on every target.
