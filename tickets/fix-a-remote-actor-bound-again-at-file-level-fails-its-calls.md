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

## Done

Commit d01d3f7d8 on `t/fix-a-remote-actor-bound-again-at-file-level-fails-its-calls`.

- **Cause, js:** `held.n()` takes the general path, a value holding an actor (`#childSend`, through `#_childRead`). The call site passed its `fr` (`sendFrom`, the front end's), but `#_childRead` took five args and dropped it, and `#childSend` sent an address it held with none. Both take it now, `#childFire` too.
- **Cause, erlang** (also without `fr`; the ticket said not checked): `bv_held_send_` built its out-going request with no `fr`. `bv_held_send_/4` takes the scope (`erlFromValue`, the value `erlFrom` writes), `/3` kept for `$new`.
- **Cause, rust:** its "wrapped child" branch takes any file cell that isn't a remote instance by its value's spelling (`isRemoteNew`) for an instance of its own, and `child_dispatch`ed it. **Fix:** the front end marks a file's cell typed as a dependency's instance, `remote` (src/remote_cells.js, after `typeCarried`; contract `Cell.remote`), and rust counts it among its remote instances. The cells a `$new` makes, which wait on its reply, are `remoteNewVars`, apart. Reading `dependencyTypes` in rust's codegen instead fails `codegen/decides_nothing`, as it should.
- **Tests:** `__tests__/classes/remote_bound_again.test.js` (every target): `held.n()`, a body's `h Service = s; h.n()` and `s.n()`, each sent with its `fr` and its reply answering. `__tests__/front/classes/remote_cells.front.test.js`: `s` and `held` marked, `k *Integer` not.

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| `held.n()`, main | no `fr` | no `fr`, reply unanswered | `ex: { n: 'error' }` | (test) |
| `held.n()`, branch | `fr: ':n'`, re 7 | same | same | (test) |
| body's `h.n()`, branch | `fr: ':local'`, re 8 | same | same | (test) |
| `remote_bound_again\|body_waits_on_new`, 4 targets; front; js; erlang and rust `classes/\|types/\|wire\|remote\|use` | 8, 6050, 5137, 10274 passed, shuffled | | | |
