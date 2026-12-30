---
created: 2026-12-29
---
# Fix: a pattern that may be a Text or a Regex compiles, and fails as it runs

Found working `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles` (2026-12-29), whose
Expect has a pattern slot take a Text and a Regex both, so this compiles.

Problem: as it runs, js replies `ex: { pattern: 'error' }`; rust doesn't build (`regex::Regex: IntoValue`
not satisfied, `Value` cannot be dereferenced); erlang and browser fail too. `main` the same.

```brevity
@pattern = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else /b+/)
```

Each codegen chooses a pattern's form by its node as it generates the call
(`expr.args[1].type === 'RegexLiteral'`, src/codegen/javascript/method_tables.js and its rust and
erlang peers), so a pattern whose form is known only as it runs has no path: a per-target copy of one
decision (notes/codegen-decides-nothing-2026-12-22.md).

Expect: the front end decides a pattern's form (a Text, a Regex, or either as it runs) and the lowered
tree says it; each target runs the either case. This runtime test, on every target:

```js
describe("a builtin's pattern, a Text or a Regex", () => {
  const script = `
    @pattern = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else /b+/)
  `;

  it('either, as it runs', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { pattern: ['xbbx', false] }, ty: ['Text', 'Boolean'], fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: { pattern: ['xbbx', true] }, ty: ['Text', 'Boolean'], fr: 'c' } },
      { output: { id: '3', re: false, ty: 'Boolean', to: 'c' } },
    );
  });
});
```

## Closed (2026-12-29)

Merged into `a-dynamic-value-is-read-by-its-slot-s-type`.
