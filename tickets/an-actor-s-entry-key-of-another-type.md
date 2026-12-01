---
created: 2026-12-01
---
# An actor's entry key of another type than Text

From `design-bracket-access`. An actor's entry is named by its address token, `c:[k]`, and a
token is text, so `@[key K]` takes `key Text` only; any other key type is a compile error.
Brevity has no Text-to-Integer read to turn `c:[3]` into an Integer key.

To decide: whether `@[i Integer] = { … }` is wanted, and if so how the token's text becomes
the key (a parse by the declared key type, failing as a bad address), on js, erlang and rust.
