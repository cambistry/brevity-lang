---
created: 2026-12-30
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs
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

## Decision (the user, 2026-12-30)

A regex should be a value, but not in this ticket: **B** here. A pattern is written where it's
used. A pattern chosen by an `if` is lowered by the front end to an `if` of two calls
(`if (c) Text.contains(t, "a") else Text.contains(t, /b+/)`), so every call has one form, which the
tree says; a regex bound to a name is refused. Regex as a value and a type is
`regex-is-a-built-in-value-and-type` (notes/regex-is-a-value-2026-12-30.md).

Branch: `t/a-dynamic-value-is-read-by-what-it-is`, as that parent's last child.

## Done

B, in the front end: src/regex_patterns.js `settleRegexPatterns`, run after parsing (src/parser.js),
before the clause passes.

- A built-in pattern method's pattern (arg 2 of `contains`, `starts_with`, `ends_with`, `index_of`,
  `before`, `after`, `split`, `replace`, `replace_first`, on Text, Blob and GraphemeText) chosen by
  an `if` whose choices include a regex: the call becomes an `if` of calls, each with one choice as
  its pattern, an `else if` chain included. Each call is its own copy, so no node is in two calls.
  The condition now runs before the call's other args.
- A regex anywhere else is refused: "a regex (/b+/) is written where it's used, a pattern method's
  pattern …: it isn't a value". That covers a regex bound to a name, replied, passed to a function,
  or as `replace`'s replacement; validate let that one through as a Text arg.
- No codegen changes: each call's arg 2 is a literal of one form, which the codegens already read.
- Tests: `__tests__/core_types/regex_patterns.test.js` (the ticket's, plus a `replace` across an
  `else if` chain), `__tests__/front/core_types/regex_patterns.front.test.js` (the lowered shape;
  the refusals; a branch of statements refused).

### Probed

| Form | js | erlang | rust |
|---|---|---|---|
| `Text.contains(t, if (c) "a" else /b+/)`, c false / true | true / false | true / false | true / false |
| `Text.replace(t, if (n > 1) "x" else if (n > 0) "b" else /b+/, "-")`, n 2 / 1 / 0 | `-bb-` / `x--x` / `x-x` | same | same |
| `r = /b+/`, `return /b+/`, `f(/b+/)`, `Text.replace("ab", "a", /b/)` | refused | refused | refused |
| `if (c) { "a" } else /b+/` (a braced branch of one value) | lowered | lowered | lowered |

Found: `if (c) /b+/ else "a"` doesn't parse, because the lexer reads the `/` after `)` as a
division. Filed `fix-a-regex-just-after-an-if-s-condition-is-read-as-a-division` in Exterminate.

## Sent back from review (2026-12-30)

The rewrite reorders the call's args: an arg written before the `if` runs after its condition. The user:
keep the args in the order written.

```brevity
log *Text = ""
first! = () -> {
  log <- log + "first "
  return "xbbx"
}
check! = () -> {
  log <- log + "check "
  return false
}
@order! = {
  r Boolean = Text.contains(first!(), if (check!()) "a" else /b+/)
  return (r, log)
}
```

```
→ { id: '1', op: 'order!', fr: 'c' }
branch, every target  ← { id: '1', re: [true, 'check first '], ty: ['Boolean', 'Text'], to: 'c' }
main js, erlang       ← { id: '1', ex: { 'order!': 'error' }, to: 'c' }      (rust doesn't build)
expect                ← { id: '1', re: [true, 'first check '], ty: ['Boolean', 'Text'], to: 'c' }
```

Before readying again (a fixup of this child's commit on `t/a-dynamic-value-is-read-by-what-it-is`):
1. `settleRegexPatterns` (src/regex_patterns.js) binds each arg written before the `if` to a name of its own,
   in order, ahead of the `if`, and each call takes the name: every arg runs once, in the order written. An
   arg after the pattern (`replace`'s replacement) runs after the condition, as written.
2. A literal or a name needs no binding; only an arg that may run something (a call) is bound.
3. Tests: `@order!` above in `__tests__/core_types/regex_patterns.test.js`, every target, replying
   `[true, 'first check ']`; the bound args in the `front` test's lowered shape.

## Done again (2026-12-30)

- Each arg written before the pattern that may run something (any but a literal or a name) is bound
  to a name of its own, in order, ahead of the `if`; the call and the `if` are a block
  (`BlockExpr`) in their place, each call taking the name (src/regex_patterns.js). An arg after the
  pattern (`replace`'s replacement) runs after the condition, as written. A block that is a whole
  reply lowers to the function's own statements, the bind ahead of the reply.
- Tests: `@order!` in `__tests__/core_types/regex_patterns.test.js`, `[true, 'first check ']` on js,
  erlang, rust and browser; the front test's lowered shape, both calls reading the one name, bound
  after the call to `f` and ahead of the reply.
- A fixup of this child's commit on `t/a-dynamic-value-is-read-by-what-it-is` (46f6e8e82).
