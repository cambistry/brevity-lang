# A regex is a value (2026-12-30)

Decision (the user): a regex should be a value, and `Regex` a built-in type of the language: held in
a name, passed, replied, in a union with Text.

Until it is, a pattern is written where it's used. A pattern chosen by an `if` is lowered by the
front end to an `if` of two calls, so each call has one form, which the lowered tree says; a regex
bound to a name is refused.

Open: whether a Regex is a wire datatype. Leaning against: a regex stays inside an actor, and a
message carries a pattern's source as Text.
