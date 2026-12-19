# A ternary `c ? a : b`, beside the value-giving `if` — 2026-12-18

Decided with the user. Amends the style rule of `single-expression-if-2026-12-06.md`; that note's
form stays.

## Decision

- **`c ? a : b` is another spelling of `if (c) a else b`.** The parser builds the same node, an
  `if` with both branches, so the condition rule (`boolean-conditions-2026-12-15.md`), narrowing
  (`u ? u.name() : "anon"`), the reply's type (the join of the branches) and every target's code
  come with it. The `else` is required: a `?` with no `:` is a parse error where it's met.
- **Both forms stay; which to write is style.** `if` remains an expression. `?:` is for choosing a
  value; `if` reads as control, whose branches may also give a value.
- **Precedence:** lowest of the operators, below `??`, `or` and `and`: `a ?? b ? x : y` is
  `(a ?? b) ? x : y`. Right-associative: `a ? x : b ? y : z` is `a ? x : (b ? y : z)`.
- **Across lines:** a ternary may break after its `?` and after its `:`, as an expression already
  continues after a trailing binary operator (`a +` / `b`). The compiler doesn't choose a layout.

  ```brevity
  label = count == 0 ?
    "none" :
    "#{count} items"
  ```

  A line *starting* with `?` or `:` is a further question: no operator continues a line from the
  front today (`a` / `+ b` is a parse error), so it would be a rule for operators generally, not
  for the ternary alone.

## What the ternary meets in the lexer and parser

Neither a lone `?` nor `:` is free: both are in use.

- **A glued `?` ends a name.** The lexer reads `ready?` as one identifier (the nullable type
  suffix, `Text?`). So `ready? a : b` is the name `ready?`; the ternary's `?` must be spaced, or
  follow a token that isn't a name.
- **`(e)?` is a presence test**, giving a Boolean (`__tests__/types/type_optionality.test.js`),
  and today it takes a spaced `?` too: `(x) ?` parses as the test. That collides with the
  parenthesised condition, `(count == 0) ? "none" : "some"`. Proposed, not yet decided: the
  presence test takes only a glued `?` (as the type suffix already does: `parser.js` reads its
  `QUESTION` unspaced), and a spaced `?` after `)` is the ternary's.
- **`:` names fields and arguments** (`Game(true, turn: 5)`, `-> result: x`), as well as a
  header's return type. The return-type colon can't start a line (a header wrapped before `:` is a
  parse error), so it never meets a ternary's. A branch that is itself a named tuple
  (`c ? (ok: 1) : (ok: 2)`) takes parens; the parser, having taken `?`, reads the first `:` after
  the branch as the separator.

## Style

- A short choice of value: `?:` on one line, condition unparenthesised unless it reads better.
- A long one, as in a template: break after `?` and `:`.
- No nested ternary in the true branch. A chain (`a ? x : b ? y : z`) parses; past two arms,
  prefer `if … else if`.
- `if` for flow: branches that do something, or a body of statements.

## Why

- `if … else` reads as program flow, which may have value-flow consequences; a ternary reads as
  value flow. The two serve different readings of the same choice.
- Ruby has both and uses them this way (its style guide prefers `?:` to a one-line `if … then …
  else … end`), as do Crystal, Julia and Swift 5.9+, which kept `?:` beside its new `if`
  expressions.
- It costs the compiler nothing past the parser: the same node as `if`.
- Multi-line is allowed because a long value choice is common in templating, and a trailing `?` or
  `:` leaves the line plainly unfinished.

## Open

- Whether `(e)?` takes only a glued `?`, freeing a spaced one after `)` for the ternary.
- Whether a line may start with a binary operator (`?`, `:`, `+`, `and`, …) to continue the one
  above.
- Whether a line break inside `(…)` should be ignored; today `(a` / `+ b)` is a parse error.
