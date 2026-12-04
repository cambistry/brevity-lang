---
created: 2026-12-04
---
# `$sub` should reply at once; `$sub.` waits for the first change

Decided (the user, 2026-12-04). A subscription comes in two forms, told apart as a call and its
silent form are:

- **`$sub`** replies at once with the current value, then on every change.
- **`$sub.`**, the silent form, sends nothing now: its first reply is the first change. For a
  subject with no current value, such as a timer or a key press.

In the language the silent form is `sub.`:

```brevity
sub. timer, () -> {}
```

Or the call's own silent spelling, the ellipsis of a fire-and-forget call
(`notes/session-2026-10-30-silent-dot-suffix.md`), to settle here:

```brevity
sub(timer, () -> {})...
```

## Today

One op, `$sub`, and each subject decides for itself whether it replies now:

- at once: a cell and a closure, a File's `read` (`opre/file.mjs`), a Dir's `names`
  (`opre/dir.mjs`), the terminal's `:size` (`kanban/bv/system/terminal.mjs`);
- nothing now: a Dir's entries (`opre/dir.mjs`, "nothing now"), the terminal's `:key`, the
  clock's `:every` (`kanban/bv/system/clock.mjs`).

So a subscriber can't tell from what it wrote whether a first reply is coming.

## Want

- `sub.` parses in the forms `sub` takes (`notes/sub-keyword-2026-11-26.md`) and sends `$sub.`.
- A subject answers each form as above on js, erlang and rust, and in opre's services (File,
  Dir) and the board's (`kanban/bv/system`). One that has no current value answers `$sub.`
  only, and `$sub` to it fails; whether one with a value answers both is to settle here.
- The board's subscriptions take the form that fits: `sub.` for the clock and the keys.
- The decision goes in `notes/`, superseding the wire-op line of `sub-keyword-2026-11-26.md`.
