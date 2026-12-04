---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/7b68f640c04e2c15525df9b17c7f1c63f2a4db3e
---
# opre's File and Dir should be tested through Opre, with whole messages

From review of `__tests__/opre/files/dir.test.js` (`f9967300`, `6c6ae5fc`). The user: the
service should be tested through its Opre interface.

## Today

`dir.test.js` doesn't go through opre. It builds the services itself
(`createFiles`, `createDirs`) and calls `service.receive(msg, main, rest)` through a helper:

```js
const ask = async (to, msg) => {
  const [head, ...rest] = to;
  (head === 'File' ? files : dirs).receive({ from: 'c', ...msg }, main, rest);
  return sent.filter(m => m.id === msg.id).pop();
};
ask(['Dir', '1'], { id: '1', op: 'names' })
```

- **The router is skipped:** the test splits the address itself (`['Dir', '1']` for `Dir:1`,
  `['Dir', '1', '[a.md]']` for the entry) and picks the service by its head, which is what
  `route` in `opre/host.mjs` does. A routing bug wouldn't show.
- **No message is whole:** `to` is an array beside the message, and `from` is added inside the
  helper, so neither side of the exchange reads as Opre (`memory/testing.md`: literal messages,
  no `ask` wrappers). `__tests__/opre/files/files.test.js` uses an `ask` too
  (`opre-file-tests-prove-one-representative-per-path`).
- **Replies carry no `from`:** `{ id: '1', re: [['a.md', 'b.md']], ty: ['List[Text]'], to: 'c' }`.
  A reply's `from` is the `to` it answered (`notes/from-names-the-sending-scope-2026-11-29.md`):
  `from: 'Dir:1'`, and `'Dir:1:[a.md]'` for an entry's. File's replies (`opre/file.mjs`, `reply`)
  lack it too. The tests lock the gap in.

## Want

- **Through the host:** each test starts opre (`start([appOf(…)])`) and sends whole messages to the
  host's addresses, `to` and `from` included, and asserts the whole reply:
  ```js
  in:  { id: '1', op: 'names', to: 'Dir:1', from: 'c' }
  out: { id: '1', re: [['a.md', 'b.md']], ty: ['List[Text]'], to: 'c', from: 'Dir:1' }
  ```
  Today the host takes a message from outside only to an app's root (`host.send(rootFile, msg)`),
  and `route` serves `File` / `Dir` only to an actor of its own (`actors.has(fromFile)`). So the
  host needs an entry for a message from outside to any of its addresses, with a relative path
  (`./tickets/*.md`) resolved from the app the message is sent within (e.g. `host.send(rootFile,
  msg)` routing by `msg.to` when it has one). Settle the shape with the user if it isn't plain.
- **Replies say `from`:** File's and Dir's replies, and their `$sub` pushes, carry the `to` they
  answer.
- **No `ask`:** `dir.test.js` and the File tests in `files.test.js` (with
  `opre-file-tests-prove-one-representative-per-path`, whichever lands second) write each message
  literally.

Done when both test files go through the host with whole messages, every reply carries `from`,
and `npm run test:opre` passes.
