---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/a5d091025549b496372f555ef78259dd31bf53eb
---
# The browser's element actors should refuse an op with args and no `ty`

Split from `an-op-with-args-and-no-ty-is-refused`, which made every compiled receiver refuse an op
with args and no `ty` (the user, 2026-12-02: "An op with args and no ty is malformed opre. The
language itself should actually reject the message";
`notes/untyped-messages-are-suspect-2026-11-27.md`).

The browser runtime's built-in actors are hand-written host code, not compiled Brevity:
`HTML:<tag>` elements, `document`, `JS` (`src/codegen/browser/runtime.js`, documents in
`src/codegen/browser/dom_documents.js`). They accept an op with args and no `ty`, and read its
named part by looking at the values. The dom tests send many such ops, e.g.
`__tests__/html/element.dom.test.js`:

```js
await el.sendAsync({ id: 'app', op: [[[span1Addr, span2Addr]], 'append!'] });
await el.sendAsync({ id: 'c', op: [[{ other: spanAddr }], 'contains'] });
```

Want:
- Each of the browser's actors refuses an op with args and no `ty` (`ex: schema_required`), as a
  compiled actor does, and splits its args by the `ty` alone.
- The dom and browser tests send their ops tagged.

Done when: a dom test sends an untagged op with args to an element and gets it refused, the
browser runtime reads no named part from values, and the dom and browser projects are green.

## Rejected (the user, 2026-12-07)

The runtime part of the branch (`t/the-browser-s-element-actors-refuse-an-op-with-args-and-no-ty`,
ae6b8887) is as wanted: routing refuses an op with args and no `ty`, `argsOf` splits by the tags
alone, and compiled js tags a call on an actor held by its address, an address arg as `*`. Keep it.

The tests aren't. `__tests__/html/element.dom.test.js` gains an in-file helper, `fieldTags`, placed
between two imports, that guesses a `$new` payload's tags from its values (every array
`List[Text]`, every number `Integer`). It breaks the testing rule (no in-file wrappers, step
builders or assertion helpers; each step literal), and it does in the test what the ticket takes
out of the runtime: reading types from values. And the tests tag address args `'Anything'`, where
compiled code sends `'*'`.

Wanted: `fieldTags` gone; each `$new` send that `makeAttached` makes, and every other, with its
`ty` written out literally at its call site; address args tagged `*`, as compiled code sends them.
The runtime and compiled-js changes stay as they are. Moved to Queued.

Answered by a5d09102 (the-browser-s-element-actors-refuse-an-op-with-args-and-no-ty).
