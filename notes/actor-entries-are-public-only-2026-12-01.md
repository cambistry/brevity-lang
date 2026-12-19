# An actor's entries are public only — 2026-12-01

Decided (the user). Supersedes the protected `[key]` and private `#[key]` forms in
`bracket-access-2026-11-30.md`, "On an actor"; the rest of that note stands.

An actor declares entries with `@[key]` and `set @[key]` only:

```brevity
C = () -> *{
  @[key Text] = { … }
  set @[key Text] = (v Text) { … }
}
```

`[key Text] = …` and `#[key Text] = …` in an actor are compile errors. Inside, `self["k"]` reads
the public entry.

## Why

An entry is how an actor presents a keyed collection to others. Inside the actor, the same
data is reached through a cell or a function with a name of its own: "just use a variable".
A protected or private entry would need a spelling of its own to be read from inside
(`self["k"]` reaching the most private, or `self~["k"]` / `self#["k"]`), for no gain over a
named function.

A type's `[key]` (`[i Integer] = (c) -> …`) keeps its bare form: it carries no sigil, as no
entry of a type's block does, and a type's block is a lexical context that holds only entries, so
a line starting with `[` can't be read as a destructure or a list. An actor's body holds
statements, where it could.
