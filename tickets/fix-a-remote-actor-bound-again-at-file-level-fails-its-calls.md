---
created: 2026-12-30
branch: t/fix-a-remote-actor-bound-again-at-file-level-fails-its-calls
---
# Fix: a remote actor bound again at file level fails its calls on rust, and sends them with no `fr` on js

Met on `plover-callback-on-rust-times-out-under-the-full-run`.

Problem: an actor made at file level and bound again by another name, the calls on that name:

```
use Service = "/service"
s = Service()
held Service = s
@n = { held.n() }
```

with `/service` a remote of `n: () -> Integer` (`remotes: [{ path: '/service', params: '()',
service: { public: { n: [{ re: ['Integer'], writes: false }] } } }]`). After the `$new` reply
(`{ id: '1', re: '#</service:1>', ty: '/service', fr: '/service' }`), `{ id: '9', op: 'n', fr: 'c' }`:

- rust answers `{ id: '9', ex: { n: 'error' }, to: 'c' }`, and sends nothing to `/service:1`;
- js (and the browser) send `{ op: 'n', to: '/service:1' }` with no `fr`, where `s.n()` sends
  `fr: ':n'`;
- erlang not checked.

Written `@n = { s.n() }`, every target sends `{ op: 'n', fr: ':n', to: '/service:1' }`.

Expect: a name bound to an actor calls it as the name it was bound from does, on every target:
`{ id, op: 'n', fr: ':n', to: '/service:1' }`, and its reply answers `n`. A test of it on every
target.
