---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/opre-gives-an-outside-call-no-from
---
# opre gives an outside call no `from`

Met in `test-what-use-bang-claims`: an actor's body calls `Gate.open()`, `Gate` a `use` of
`"gate"`, outside the app. The host hands `external` `{ id, op: 'open', to: 'gate' }` with no
`from`: `route` (opre/host.mjs) sends to `outside(msg)` before `fromOf` fills the sender in, and a
body's own call names none. Its reply can only reach the actor by a peer guessing its file
(the test addresses `…/slow.bv`). A call from a handler names its scope (`:wake!`) but not the
file, so the same holds there.

Want: a message leaving the host carries `from` as the actor's address (`fromOf`), so an outside
peer can answer it; a test of a body's and a handler's call answered from outside by its `from`.
