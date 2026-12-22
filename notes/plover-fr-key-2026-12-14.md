# The sender's key is `fr` — 2026-12-14

Decided (the user, ticket `change-plover-from-to-fr`). Renames the key of
`from-names-the-sending-scope-2026-11-29.md` and every note before it that writes `from` in a
message; what the key holds and how a reply flips it are unchanged.

A message's keys are all two characters: `id`, `op`, `re`, `ex`, `ty`, `to`, `fr`.

```js
{ id: '4', op: '$get', to: ':Q:count', fr: 'c' }
{ id: '4', re: 3, ty: 'Integer', to: 'c', fr: ':Q:count' }
```

## The request group binds `fr`

A function's second group binds the request's sender by the key's name: `(:fr)` or
`(fr: name)`, a class's `*(x)(:fr)` likewise (the user, 2026-12-15). The group binds "fields of the
function's request", so it names them as the message does. Supersedes the `(:from)` spelling of
`receiving-from-2026-11-30.md`; what it holds is unchanged.

## Not renamed

- Plover's trace log line (`{ from, msg }`): the host's own record, not a message.
- The runtimes' internal names for the sender (`from` params, `req_from`, `BvDep.from`): only the
  key on a message, and the records a runtime keys alongside one, take `fr`.
