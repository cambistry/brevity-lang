---
created: 2026-11-27
---
# The browser should refuse File and Dir

Today: `File` and `Dir` aren't forms yet (notes/file-views-and-codecs-2026-11-27.md), so
`use File` and `Dir(…)` fail on every target for that reason alone. Tests that need a file
system are named `*.fs.test.js` and don't run on the browser (`lacks: ["fs"]` in
src/codegen/browser/jest.json; memory/testing.md).

Expect: once File and Dir compile on js, erlang and rust, the browser target refuses them with a
compile error that says the browser has no file system, tested in a plain `*.test.js` that runs
everywhere and compiles for the browser target.

## Out of scope (2026-11-29)

Browser file access is out of scope for now (the user, planning the queue). Not worked in this
queue.
