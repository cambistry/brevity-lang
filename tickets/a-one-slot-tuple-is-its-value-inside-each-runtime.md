---
created: 2026-12-10
---
# A one-slot tuple is its value inside each runtime

`notes/opre-one-slot-tuple-2026-12-09.md`'s rule, applied as written: a one-slot tuple is its
value "on the wire as in the language", "wherever a tuple is written"
(`notes/opre-one-slot-inside-2026-12-10.md`, the user's).

Today every runtime holds a one-slot tuple bracketed inside and converts at the edge:
- js and browser: `_bv_wire_out` / `_bv_wire_in` (src/codegen/javascript/runtime/wire.js:231,
  :260), `_bv_reply_one` (:337), the browser host's routing (src/codegen/browser/runtime.js:1393);
- erlang: "Inside, tuples are lists" (src/codegen/erlang/preambles.js:804), `bv_one_slot_` (:811);
- rust: src/codegen/rust/types.js, src/codegen/rust/program.js;
- the opre host and its `.mjs` actors: opre/host.mjs:273-313, opre/README.md ("`msg.op[0]` is
  always its arg list and `re` a list").

Found reviewing `the-reply-shape-matrix-builds-through-each-target-s-compiler`, whose matrix
wrote `re: [1], ty: ['Integer']` and converted it before comparing: nothing refused the form
because the representation inside is that form.

Want:
1. No runtime holds a one-slot tuple in brackets: messages within an actor and between a
   program's instances, dispatch, replies, an `.mjs` actor's view of its messages.
2. `[x]` as a tuple is refused wherever it's met, not only on arrival from outside.
3. The edge collapse and bracketing go.
4. Tests on every target: a one-slot tuple within an actor (an instance's call and reply, a
   class's function, a lambda) is its value; a bracketed one arriving is refused, a request with
   `bad_op` and a reply as malformed (the reply half has no test today).

Settled (the user, 2026-12-10): a value always carries its type, inside as on the wire
(`typed-tree-2026-12-09.md`, decision 7), so a one-element List is never taken for a tuple. A prompt follow-up of the one-slot rule's work, to make the runtimes consistent with
it; the order of targets is free.

## Decisions (2026-12-10, the user's)

- **Messages only.** Every message holds a one-slot tuple as its value: sends, dispatch, replies,
  subscriptions, writes, `$new`, entries, the browser host's routing, the opre host and its
  services and `.mjs` actors. A handler's own reply variable and a call's result inside generated
  code stay the program's list, read by tag at the message: filed as
  `a-handler-s-reply-and-a-call-s-result-hold-one-value-bare` (To Do).
- **One empty List** is `re: []` with its tag alone; the `[[]]` exception goes (every value is
  typed, so its tag says which).
- **Live text's tag:** a List's tag is its elements' types by position, never a content type, and
  no `ty` holds `%or`/`%and`. Its own ticket, next: `a-list-s-tag-is-its-elements-types-by-position`
  (Queued). Here, live text's reply takes that form: `re: ['intro ', '#<:template:@0>'], ty: ['%t',
  'List', 'Text', '&Text']`; other List tags stay as they are until that ticket.

