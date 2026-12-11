---
created: 2026-12-10
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-one-slot-tuple-is-its-value-inside-each-runtime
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
- **Lists, folded in** (the user's review, 2026-12-10): `a-list-s-tag-is-its-elements-types-by-position`
  is done here, as that ticket states it. A List's elements travel as a tuple, one bare: `[5]` is
  `re: 5, ty: ['%t', 'List', 'Integer']`; `['intro ', x]` is `ty: ['%t', 'List', ['Text', '&Text']]`.
  A List's tag is `['%t', 'List', T]`, `T` its elements' types by position as a tuple; no `ty`
  holds `%or`/`%and`. Empty: `re: []`, `ty: ['%t', 'List']` (default).
- **A one-slot args tuple's `ty` is bare too** (the review): `op: [5, 'f'], ty: 'Integer'`, never
  `ty: ['Integer']`, which is refused (`bad_op`) as a bracketed `op` is. Tests and fixtures
  corrected wherever they write it.
- **The reply-shape matrix's wanted values** take these forms where this branch's probe reads them.

## Done

On `t/a-one-slot-tuple-is-its-value-inside-each-runtime` (erlang and rust ported on branches of it,
merged in):

- **js** (`src/codegen/javascript/`): `_bv_wire_out`, `_bv_wire_in`, `_bv_wire_create` and
  `_bv_reply_one` gone (`runtime/wire.js`). Every message is built in wire form where it's made:
  `_bv_call_op`/`_bv_call_msg` for a call's op (sends, fires, `$sub` reads, `$new`, self, child and
  context calls, writes, entries, `test:` messages), `_bv_reply_of` for a reply (a handler's post,
  `test: { get }`, a cell's read, an instance's post). Read by its tag where it's read: `BvObject.byTy`
  and `BvObject.tags` take a lone tag (a type, or a `%` form) as one value; `_bv_args_of` /
  `_bv_re_of` for an entry's key, a `$set`'s args, a subscription's key, a pending reply.
  `_bv_malformed` refuses a bracketed one-slot tuple at dispatch, from anyone (`bad_op`), and
  `_bv_bracketed` a reply to a pending call (malformed). A reply leaving on the wire has its Lists
  read out of their cells (`_bv_wire_lists`): a List forwarded from a call's reply went out as cells
  (`{ head, tail }`), on `main` too.
- **browser** (`src/codegen/browser/runtime.js`): its routing edge (`inward`/`outward`) is refusal
  only; the host's replies are built bare (`hostRe`: a List tagged a List, named values `[{ … }]`),
  its `$set` args, event args and hole replies read by tag.
- **erlang** (agent port): edge collapse/bracketing gone (`json_encode_wire` plain); messages in
  wire form throughout; past "messages only": a handler returns `{ok, Re, Ty}` in wire form, an
  in-program call carries its arg with its tag (`{bv_varg, V, T}`), a reply between processes
  `{bv_re, Re, Ty}`; a reply of one null value carries `ty: 'null'`.
- **rust** (agent port): `bv_opre_in`/`bv_opre_out`/`bv_opre_refused`/`bv_one_slot` gone; messages in
  wire form (`bv_op_arg`, `bv_reply`, `bv_arg_values`, `bv_reply_values`); refusal at dispatch and in
  every reply reader; an instance function returning a union (`Integer?`) is tagged from its value
  (it had no `ty`).
- **opre** (`opre/host.mjs`, `file.mjs`, `dir.mjs`, README): the host's `.mjs` edge and File/Dir's
  conversion gone; File and Dir read args by tag and reply bare; a bracketed one-slot tuple to
  them is refused. The board's system actors (`kanban/bv/system/{clock,process,station,terminal}.mjs`)
  reply bare and read a lone arg by its tag.
- **One empty List** is `re: []` with its tag (`_bv_to_wire`, erlang's and rust's equivalents);
  **live text's** reply is tagged `['%t', 'List', 'Text', '&Text']` (`src/extract_passes.js`).
- **Tests:** `__tests__/cam/one_slot_inside.test.js` (new: an instance's call and reply, a List of
  one and an empty List through an instance, a class's function, a lambda, an instance's op taking
  a lone arg bare and refusing it bracketed); `one_slot_tuple.test.js`'s empty-List case. Bracketed
  one-slot expectations corrected: `type_list_fields`, `type_coercion` (2), `empty_list_and_null`,
  `element.dom` (3), `event.dom` (6), `live_text_values` (2), `kanban/bv/__tests__/{lists,tickets}`;
  opre fixtures (`twin` ×2, `greeter`, `relay`, `counter`, `sizer`, `writer`). The reply half of item
  4 was already tested (`address_replies.test.js`).
- Full suite green (29875, opre 87), board 295.

Not changed, for the user:
- **Service and interface documents** (`dom_documents.js`, `opre/file.mjs`'s `document`, the board's
  `.mjs` documents) write a signature's reply as a list of types (`re: ['Text']`). A document's
  signature, not a message; left as it is.
- **Running copies of `kanban/`:** `~/code/kulakanban` runs a copy of `kanban/` on this checkout's
  `opre`. Once this lands, its copy of `kanban/bv/system/*.mjs` needs the new copy, or its board's
  system actors send bracketed replies that the host refuses. A running bv board here needs a
  restart for the same reason.

Follow-ups filed: `a-list-s-tag-is-its-elements-types-by-position` (Queued),
`a-handler-s-reply-and-a-call-s-result-hold-one-value-bare` (To Do; js and rust).

### Probed

The reply-shape report (`the-reply-shape-matrix-builds-through-each-target-s-compiler`'s, copied in
for the run and not committed): every read in every form and place, 3122 rows a target, built and
run, `re` and `ty` matched, this branch against `main` (eebf88e0's run).

| Target | `main` passing | Branch passing | Worse | Better |
|---|---|---|---|---|
| js | 2686 | 2753 | 0 | 67 |
| erlang | 2512 | 2524 | 0 | 12 |
| rust | 1878 | 1878 | 0 | 0 |
| browser | 2693 | 2763 | 0 | 70 |

The rows better are the forwarded-List and empty-List ones (js, browser) and erlang's
lambda-rest-param, nullable-actor and union-forward rows. Not probed: opre (no opre rows; its
project's tests, 87, green).
