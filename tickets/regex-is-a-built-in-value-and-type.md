---
created: 2026-12-30
---
# A regex should be a value, and `Regex` a built-in type

Follow-up of `fix-a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs`, which took B: a pattern
is written where it's used (notes/regex-is-a-value-2026-12-30.md).

Today: a regex is only a literal at a pattern method's arg. A regex bound to a name is refused, and
so is `r Regex = /b+/` ("'Regex' is not a type"). A pattern chosen by an `if` is lowered to an `if`
of two calls. Each target builds a pattern's form from the literal's source (js, erlang, rust
`method_tables.js`), and rust's regex is a bare `regex::Regex`, never a `Value`.

Expect:
- `Regex` is a built-in type, part of the language: a program writes it, a name holds a regex, a
  function takes and replies one, and it is in a union with Text (`Text | Regex`).
- A regex is a value kind on every target. Each target's pattern methods run on that value, its
  anchored and replacing forms included, not on a literal's text; rust gets a `Value` kind for it.
- The `if`-of-two-calls lowering is no longer needed for a pattern; whether to keep it as an
  optimisation is this ticket's call.
- Open: whether a Regex is a wire datatype (sent and replied across actors). The user leans
  against: a regex stays inside an actor, and a message carries its source as Text. Settle it
  before building.
- Tests: a regex held, passed, replied within an actor, in a union with Text, on every target;
  and either the wire form or a compile error for a Regex in a message, by what's settled.
