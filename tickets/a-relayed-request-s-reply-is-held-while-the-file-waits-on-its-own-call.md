---
created: 2026-12-21
---
# Fix: a relayed request's reply is held while the file waits on its own call

Found probing `a-sub-to-a-use-name-relays-only-its-first-reply` (2026-12-21).

Problem: on `main` (af01473c2) and that branch alike, erlang and rust hold the reply; js is right.

```brevity
use Svc = "./svc" as { n () -> (Integer) }
@own = () : Integer -> Svc.n()
```

```
> { id: 'a', op: 'n', to: ':Svc', fr: 'c' }     < { id: '1', op: 'n', to: './svc', fr: ':' }
> { id: 'b', op: 'own', fr: 'c' }               < { id: '2', op: 'n', to: './svc', fr: ':own' }
> { id: '1', re: 5, to: ':', fr: './svc' }      js: < { id: 'a', re: 5, to: 'c', fr: ':Svc' }
                                                erlang, rust: nothing, while '2' is awaited
```

The same wrong hold for a relayed `$sub`'s (or `$sub.`'s) first reply. A relayed subscription's later
replies go back as they come on that branch: only the first, which the relay's request awaits,
is held.

Expect: a relayed request's reply goes back as it comes, while the file waits on another, on every
target; a test beside `__tests__/cam/use_names.test.js`.
