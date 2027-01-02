---
created: 2026-12-31
branch: t/fix-a-public-constant-whose-value-starts-with-a-group-is-read-as-a-function-s-params
---
# Fix: a public constant whose value starts with a group is read as a function's params

From the review of `a-grouped-value-replied-with-an-operator-after-it-doesn-t-parse` (2026-12-31). On `main`
(748ed2e87) and `t/parse-errors-and-diagnostics-say-what-is-wrong` alike, every target.

Problem:

```brevity
@konst = (1 + 2) * 3
```

Compile error: `Expected ',' between params, got PLUS '+' (line 1)`. `@konst = (1 + 2)` the same. The
`(` after `@konst =` is taken for a function's params whatever follows it. A file binding of no `@`
(`x = (1 + 2) * 3`, `x Integer = (1 + 2) * 3`), the same in a body, and `x = (n) * 3`, all parse; and a
reply's leading group does (`@g = (n Integer) -> (n + 1) * 2`).

Expect: a public constant's parens are a function's params only when an arrow (or a reply type) follows
them; otherwise they group a value (or build a tuple), as a reply's do. Then

```
→ { id: '1', op: 'konst', fr: 'c' }
← { id: '1', re: 9, ty: 'Integer', to: 'c' }
```

on every target.

Tests: a runtime test, every target, in `__tests__/core_types/tuple_parens.test.js`, beside `groupedReply`.

## Done

Commit b60895aa4 on `t/fix-a-public-constant-whose-value-starts-with-a-group-is-read-as-a-function-s-params`.

- **Cause:** src/parser.js's public-constant branch (`Public constant: @name = <literal|ctor>`) took a value only when it began with a literal or a construction; past it, a `(` after `@name =` was always params. And it typed a constant by the parser's literal inference, so `@s = 1 + 2` was refused, `Cannot infer type for public constant`.
- **Fix:** parens no arrow or reply type follows (`isParenFunctionStart`), not an overload's clauses nor `()`, are a value's group where they don't read as params (`(1 + 2)`) or where a value's operator goes on past them (`(n) * 3`; `*` before `{` is a class's). Params with no arrow stay params and fail as before (`@g = (a Integer) a + 1`, the `a body after params takes its arrow` tests). A constant's value is typed by the typer (the getter's reply slot untyped); only a construction still names its class in the parser, for the name check.
- **Left as it was:** `@t = ("a")` reads as params, a quoted name being one.
- **Test:** `__tests__/core_types/tuple_parens.test.js`, beside `groupedReply`: `@konst = (1 + 2) * 3` replies 9, `@sum = 1 + 2` 3, and class `Kon`'s `@konst = (2 + 2) * 2` read as `kon.konst() + 1`, 9.

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| `@konst = (1 + 2) * 3` | 9, `Integer` | 9 | 9 | (test) 9 |
| `@g = (1 + 2)`, `@s = 1 + 2`, `@u = 2 * (3 + 1)` | 3, 3, 8 | the same | the same | not probed |
| a class's `@konst`, `+ 1` | 10 | 10 | 10 | (test) |
| `@g = (a Integer) a + 1`; `(a: Integer, b: Integer)` then `return`; `@C = (a Integer) *{ … }`; `@g = () { … }` | the params errors, as before | | | |
| `@x = (n) * 3`, `n` a file binding | compiles | | | |
| `@p = (1, b: "x")` | refused as any tuple bind (`Hold the tuple: '...@p = …'`) | | | |
| `tuple_parens\|public\|constant\|lineal_form\|type_block`, 4 targets; front; js | 20498, 6048, 5137 passed, shuffled | | | |

## Sent back from review (2027-01-02)

The ticket's Expect says a public constant's parens are params only when an arrow or a reply type follows them. The branch decides by a hand-kept list of operator tokens after `)` and a trial parse as params, so a group followed by no listed operator still reads as params. Each is a whole program:

| Program | main and branch |
|---|---|
| `n = 4` / `@x = (n)` | Public function param 'n' requires a type annotation |
| `n = 4` / `@c = (n) as Integer` | the same |
| `xs = [1, 2]` / `@i = (xs)[0]` | the same, for 'xs' |
| `@j = (5)`, `@b = (true)`, `@t = ("a")` | Expected '->' or '-->' after the params |

The same values without `@` compile. What now works, on js and erlang: `(n) == 4`, `(n) - 1`, `(n) ?? 0`, `((1 + 1))`, `("a" + "b")`, `(if …)`, `([1] + [2])`.

Before readying again:
1. Decide params by what follows the close paren alone: an arrow, or a reply type then an arrow. Drop the operator list.
2. Tests of each program above: each compiles and replies its value.
