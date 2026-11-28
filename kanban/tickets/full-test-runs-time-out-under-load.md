---
created: 2026-11-27
---
# Fix: a full test run times out tests under load

Problem: `npm run test` runs js, erlang, rust and dom together; on an 8-core machine the load
average reaches 21–23, and one or two tests time out per run, a different one each time (erlang
"router timeout waiting for event", 15 s; rust "binary timed out waiting to read input"; whole
files near 300 s). On 2026-11-27 five full runs failed this way. Each failing file passed alone,
and each project passed run alone.

Expected: a full run is green when every project is green on its own. Find what saturates: the
worker count per project (four projects' workers at once), the rust builds, the erlang VMs, and
size timeouts or workers so a failure means a real fault.
