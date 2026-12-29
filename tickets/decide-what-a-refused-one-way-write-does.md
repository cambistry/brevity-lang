---
created: 2026-12-07
---
# Decide: what a refused one-way write does

From `notes/writes-are-one-way-2026-12-07.md`.

Today: `c <- n` to another actor doesn't wait, so when the receiver refuses it (a wrong type, a
revoked grant, a dead remote) nothing hears.

Expect: not decided.

Decide: dropped silently, a fault at the receiver, a fault sent back to the writer's actor, or a
runtime fence that collects outstanding acks before the writer's next send to another actor or its
reply (which would also keep cross-actor order: B reading `c` after `c <- n` on A).
