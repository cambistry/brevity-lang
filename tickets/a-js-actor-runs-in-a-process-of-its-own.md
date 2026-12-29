---
created: 2026-12-22
---
# A js actor should run in a process of its own

Today: on the js target every actor is a module loaded into the host's process (opre/README.md,
"Targets"): its messages pass between actors as JS objects, never as the JSON lines an erlang or
rust actor's cross (`src/codegen/wire_json.js`). On rust each actor is a process of its own; on
erlang every actor runs in one VM, apart from the host. So the board, run on js as `npm run board`
runs it, never exercises the wire codec or a process boundary, which defeats much of its dogfooding.

Expect: each js actor (a built `.bv` file) in a process of its own, or a worker, as a rust actor is,
its messages crossing as JSON lines; the `.mjs` actors beside it as the design settles.

Decide: child processes or worker threads, and whether the in-process form stays for tests.

Seen 2026-12-22 profiling the board: on js its keys' CPU goes to in-process messaging
(`#selfSend`, `#dispatch`, `_receive`, about 25%) and Text escaping (about 13%); file access is
under 3%.
