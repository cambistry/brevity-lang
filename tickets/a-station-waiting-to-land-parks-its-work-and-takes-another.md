---
created: 2026-12-01
---
# Investigate: a station waiting to land could park its work and take another ticket

From `stations-land-one-at-a-time-under-a-landing-lease`, where a station waiting for the
landing lease simply waits.

Investigate whether, rather than wait, a station should park its ready branch, take the next
Queued ticket, and come back to land when the lease is free: what marks a branch as ready and
waiting, how the station notices the lease is free, what happens to the ready branch's tests
when `main` moves meanwhile, and whether one station holding two tickets fits the claims model.
