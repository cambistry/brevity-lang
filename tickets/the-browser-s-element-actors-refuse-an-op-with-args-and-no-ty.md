---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-browser-s-element-actors-refuse-an-op-with-args-and-no-ty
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
