# Fences close on their own length — 2026-12-20

Decided (the user), 2026-12-17, in `fences-should-have-to-match-length-as-well`. Supersedes, in
`comments-and-fenced-text-2026-12-02.md`, "Exact length for `-` only" and the "Closes on" row of
its table: an `=` fence no longer closes on any `=` fence.

## Decision

A fence closes on a fence of its kind and exactly its opener's length, `-` and `=` alike, for
fenced text and block comments.

```brevity
t Text = ====
  ===
  =====
  ====
\ t is "===\n=====": a fence of another length is text
```

## Why

- **One rule for both kinds.** The 2026-12-02 exception made `=` the odd one out for no gain a
  reader sees: the fences look alike, and only one kind took its length into account.
- **A run of `=` is quotable without escaping.** Under the lazy close, an `=` line in the text
  had to be written `#{"====="}`; with an exact close, a longer or shorter opener holds it as it
  is, as a `-` fence holds dash lines.
