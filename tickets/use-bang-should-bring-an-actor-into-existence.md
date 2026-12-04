---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/b54390a37869511b4f5fb66dc7f91670495cf048
---
# `use!` should bring an actor into existence

Design: `notes/a-file-actor-exists-from-its-first-message-2026-12-02.md`, "`use!`".
After `an-app-s-root-should-run-as-an-actor`, which makes a file actor exist only from its first
message.

Today: `use` binds a name, as a statement (`use Audit = "./audit"`) or an expression
(`use("./audit")`, `use-as-binding-2026-11-18.md`). Every actor an app uses is created at launch.
Once the ticket above lands, nothing brings a file into existence except a message, so a file
loaded only for its side effects (a body with no names) has no way to run.

Want:

    use! Audit = "./audit"
    Registry.add(use!("./plugin"))

- `use!` is `use` that also creates the actor, in both forms. Otherwise it is `use`: the same
  sources, binding, hoisted manifest entry and `as`.
- It runs where it is evaluated: a statement when the actor holding it reaches it, an expression
  when the expression is evaluated.
- It does not wait for the target's body.
- On an actor that already exists it does nothing; in an inner scope, only the first run creates.

All targets: the create is a host request, like a message, so js, erlang and rust each need it.

Done when: tests show a file with only a body runs when `use!`d (statement and expression) and not
when `use`d, a second `use!` does nothing, an inner-scope `use!` creates on its first run; the
language docs show it; the full suite is green.

## Decision (the user, 2026-12-02)

- Both forms: `use! X = "…"` and `use!("…")` as an expression. The note's "statement only" goes.
- On the wire, `use!` is a one-way `{ op: '$use', to: <address> }`: no id, no reply. The host
  creates the actor if it doesn't exist, and delivers nothing; the actor never sees it.
