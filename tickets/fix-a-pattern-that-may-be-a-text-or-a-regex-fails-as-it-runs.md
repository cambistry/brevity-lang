---
created: 2026-12-30
blocked: design
---
# Fix: a pattern that may be a Text or a Regex fails as it runs

Split from `a-dynamic-value-is-read-by-its-slot-s-type` (2026-12-30), which merged
`a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs` (that ticket holds the history).

Problem: as it runs, js replies `ex: { pattern: 'error' }`; rust doesn't build (`regex::Regex: IntoValue`
not satisfied, `Value` cannot be dereferenced); erlang fails too. `main` 45ea535e2 the same.

```brevity
@pattern = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else /b+/)
```

Each codegen chooses a pattern's form by its node as it generates the call
(`expr.args[1].type === 'RegexLiteral'`: js 17 sites, erlang 26, rust 25, in each
`method_tables.js`), a per-target copy of one decision (notes/codegen-decides-nothing-2026-12-22.md).
A regex held in a name (`r = /b+/`, typed `Regex` by the front end) takes the same path as a Text
for the same reason. `r Regex = /b+/` is refused: "'Regex' is not a type".

## Expect

The front end decides a pattern's form, a Text, a Regex, or either as it runs, and the lowered tree
says it. This runtime test, on every target:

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

## Blocked

**Question (what a value is, yours):** is a regex a value?

- **A.** Yes: a value kind on every target, held in a name, passed, in a union with Text; `Regex` a type
  a program writes. Each target's pattern methods run on a regex value, not a literal's text. Rust
  needs a `Value` kind for it (today a regex is a bare `regex::Regex`, never a `Value`), and js's and
  rust's anchored and replacing forms, now built from the literal's source, read the value's.
- **B.** No: a pattern is written where it's used. A pattern chosen by an `if` is lowered by the front
  end to an `if` of two calls (`if (c) Text.contains(t, "a") else Text.contains(t, /b+/)`), so every
  call has one form, which the tree says; a regex bound to a name is refused.

Leaning B: the test passes with no runtime form on any target, and nothing today can name the type
a held regex would have. A is the larger language change. Nothing is built.

Branch: `t/a-dynamic-value-is-read-by-what-it-is`, as that parent's last child.
