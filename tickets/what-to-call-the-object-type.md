---
created: 2026-12-06
---
# Decide: what to call the Object type, or whether to have one

Expect: it's called Tuple, as decided below.

Today (2026-12-06, the user): "Object" misleads. In Brevity, actors and classes are the object model,
in the OOP sense; "object" here means JavaScript's. It was called Structure first, and took
"Object" because the word was free. What it is: a parameter list, an argument list, the
abstraction that carries data through a pipeline, into a function or back from one. It deserves a
word people can think with, not only "how the syntax works": its mechanics are specific and
understandable.

Today's facts (`notes/object-model-2026-12-02.md`): positionals, then named fields; the shape of every
call's args, every reply, a destructure's source, a declared type's stored fields. A known shape
needs no name (`(x, y)`, `(Text, n: Integer)`). The name is needed only where the shape is open:
a param or cell of any shape (`o Object`), a `...` into an unknown shape, a computed `put`. The
note already rejected a static Structure beside a dynamic Object.

Candidates:
- **Tuple** (Swift's labelled tuple is exactly `(1, 2, k: 3)`). Elsewhere a tuple is unnamed and
  fixed-size.
- **Args**: most honest; reads oddly as a reply's type.
- **Record**: names central; Erlang and ML mean narrower things.
- **Structure**: the old name; suggests a declared layout.
- **Pack**: what the runtime calls it (`pack`, `splat`); a coined word.

Leaning (Claude): Tuple, with computed-key `put`/`get` moving to Map, so the type means only an
open shape. To settle: the word, whether computed keys stay, and the rename's reach (`Object.put`,
`Object.has`, errors, docs, tests).

## Decision: Tuple (the user, 2026-12-06)

Tuple, by the precedent of labelled tuples (Swift's `(1, 2, k: 3)`). It fits the arity rule for
positionals. A one-value positional tuple is that value, as in Swift (`(5)` is `5`, no one-tuple),
Haskell and ML (parentheses group), and Common Lisp's multiple values (`(values x)` is `x`);
Python and Rust (`(x,)`) are the counter-examples. Brevity's own case: a named part doesn't
collapse (`(k: 1)` is a Tuple; `(1, k: 2)` bound to one name takes `1`, the named part left).

Still open: whether computed-key `put`/`get` move to Map; the rename's reach (`Object.put`,
`Object.has`, errors, docs, tests, notes).

