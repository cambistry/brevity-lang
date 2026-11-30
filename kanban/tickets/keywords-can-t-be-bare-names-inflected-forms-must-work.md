---
created: 2026-11-03
---
# Fix: keywords as bare names should get a keyword error; inflected forms should work

Expected: a keyword (src/lexer.js:1: return, over, if, as, self, set, …) can't be used in bare form as any kind of name. That covers functions, cells, locals, params, classes and types, including ::over, because :: uses the name uninflected. Inflected forms are ordinary names: @over and #over. A keyword reserves only the bare name, as a keyword of the source grammar, not because of the wire (notes/at-sigil-internal-and-quoted-names-2026-11-12.md): a public `@if` is wire `if`, so an actor's external interface isn't limited by the source grammar.

Problem: the bare form is rejected today, but by accident, with messages that don't say why. And one of the inflected forms is broken:

```text
┌────────────────────────────────────────┬───────────────────────────────────────────────────────────┬───────────────────────────┐
│                 Source                 │                           Today                           │         Should be         │
├────────────────────────────────────────┼───────────────────────────────────────────────────────────┼───────────────────────────┤
│ over = (n Integer) { … } (also if = 1) │ file actor takes no body opener — remove the leading '='  │ keyword error             │
├────────────────────────────────────────┼───────────────────────────────────────────────────────────┼───────────────────────────┤
│ over = 1 in a body                     │ Unexpected token in expression: EQUALS                    │ keyword error             │
├────────────────────────────────────────┼───────────────────────────────────────────────────────────┼───────────────────────────┤
│ (over Integer)                         │ Expected RPAREN, got KEYWORD 'over'                       │ keyword error             │
├────────────────────────────────────────┼───────────────────────────────────────────────────────────┼───────────────────────────┤
│ ::over = (a: Integer)                  │ Expected IDENT, got KEYWORD 'over'                        │ keyword error             │
├────────────────────────────────────────┼───────────────────────────────────────────────────────────┼───────────────────────────┤
│ :over = f()                            │ compiles, then any use of over fails with Expected RBRACE │ keyword error at the bind │
├────────────────────────────────────────┼───────────────────────────────────────────────────────────┼───────────────────────────┤
│ #over = … / #over(1)                   │ works                                                     │ works                     │
├────────────────────────────────────────┼───────────────────────────────────────────────────────────┼───────────────────────────┤
│ @over = … / @over *Integer = 0         │ the declaration compiles                                  │ works                     │
├────────────────────────────────────────┼───────────────────────────────────────────────────────────┼───────────────────────────┤
│ @over(1) / return @over                │ Unexpected token in expression: AT                        │ works                     │
└────────────────────────────────────────┴───────────────────────────────────────────────────────────┴───────────────────────────┘
```

Expected: the error names the keyword and the position, e.g. 'over' is a keyword and can't name a function; use '@over' or '#over'.

To decide:

- **Member access:** a published @over is consumed from outside as .over. Svc.over() fails today. If @over is allowed, .over has to work, or callers can't reach it.
- **Named keys:** return over: 1 compiles, but the named param (over: n Integer) fails with Expected RPAREN. Is a key a name under this rule, or a label that a keyword may fill? If keys are allowed, :over would stay an error (it binds the bare local over), and over: n = f() would be the way to destructure it.

Done when:

- Every bare position in the table fails with the keyword error.
- @over works in declarations and in expressions, on every target, as #over already does.
- Member access and named keys behave as decided.

## Decision (the user, 2026-11-30)

1. **Member access.** After a `.`, a keyword is a member name: `Svc.over()`, `x.over` and
   `k.over!(1)` reach a published `@over`. The dot rules out the keyword's syntax. Making this
   the rule for every keyword, tested with all of them, is
   `a-keyword-after-a-dot-is-a-member-name`.
2. **Named keys.** A key is a label, and a keyword may fill it: `return over: 1`, a named param
   `(over: n Integer)` (its local is `n`), and `over: n = f()` to destructure it. `:over` stays a
   keyword error, since it binds the bare local `over`. Tested.
