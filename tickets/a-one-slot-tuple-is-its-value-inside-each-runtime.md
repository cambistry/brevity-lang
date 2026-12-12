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

## Decisions (2026-12-11, the user's: the second review)

`notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md`. A collapsed lone arg makes `op`
unreadable once chains exist (`op: ["wow!", "store!"]`: one call, or two steps?), so:
- **An op's arg tuple is always an array:** `op: [[5], 'f']`. Its `ty` still reduces `[T]` to `T`
  at every level: `ty: 'Integer'`; names-only `op: [[{ k: 1 }], 'f'], ty: { k: 'Integer' }`.
- **A reply collapses, names-only included:** `re: { a: 1, b: 2 }, ty: { a: 'Integer', b:
  'Integer' }`; a names-only declared type's value too, `re: { dismiss, code }, ty: ':Signal'`. As
  an arg it is its object in the arg tuple: `op: [[{ dismiss, code }], 'f'], ty: ':Signal'`.
- **`$as`'s type is its arg,** tagged: `op: [['Integer'], '$as'], ty: 'Type'` (`'Type'` a default).
- **An arg-less step is its bare name;** `[[], name]` is refused.
- **A List's elements are values, never tuples:** `[(1, 2)]` is a compile error.

## Done

On `t/a-one-slot-tuple-is-its-value-inside-each-runtime` (erlang and rust ported on branches of it,
merged in). The note: `notes/opre-list-tags-2026-12-10.md` (supersedes the List and op-`ty` lines
of the 12-09 one).

**The first round** (sent back 2026-12-10): every message holds a one-slot tuple as its value, the
edge conversions gone, on js, browser, erlang, rust, opre (host, File, Dir) and the board's system
actors; a bracketed one-slot tuple refused at dispatch and in every reply reader; one empty List
`re: []` with its tag; a List forwarded from a call's reply no longer sent as cells (on `main` too).

**The review's round:**
- **An op's `ty`** is a tuple of its arg elements' tags, so a lone element's tags stand alone:
  `op: [5, 'f'], ty: 'Integer'`. A bracketed one-slot `ty` (`ty: ['Integer']`, an op's or a
  reply's) is refused (`bad_op` / malformed), including a message the file routes to an instance.
  js: `_bv_call_op`, `_bv_op_tys`, `_bv_malformed`, every reader of an op's tags (dispatch, writes,
  entries, subscriptions, `#_wireArgs`, the test path, the browser runtime's `argsOf`, File).
- **A List's tag is its elements' types by position** (`['%t', 'List', T]`; one element's tag alone,
  none for an empty List), **and a List of one is its element** (`re: 5, ty: ['%t', 'List',
  'Integer']`). js `_bv_tagged` makes a value's message form from its slot's type where a message is
  built (`_bv_call_op`, `_bv_reply_of`); `_bv_from_wire` / `_bv_text_map` read by the tag;
  `_bvTyOf` tags a List by its elements; `_matchTypes` checks each element's tag against a List
  type's element type. No `ty` holds `%or`, and a union tag is no value's.
- **Live text** `['%t', 'List', ['Text', '&Text']]` (the general form).
- **`$extend`'s record** is tagged (`ty: [{ block, instance }]`), its name Lists by position; it was
  sent untagged.
- **A Tuple as a call's only arg** goes bare, tagged by its shape; a held one-slot tuple (a call's
  result passed on) is its value.
- **`test: { set/update }`** takes `ty` in message form.
- **browser:** the host tags a List it replies by its elements, a List of one its element; an
  element's children read by their tag.
- **opre and the board:** File reads its args by tag; Dir's names by position; the system actors
  (station, terminal, git, process) read and reply Lists by position.
- **erlang** (agent): messages built in the new form where made and read by tag (`bv_op_msg_`,
  `bv_re_msg_`, `bv_msg_tagged_`, `bv_read_arg_`, `bv_read_re_`), List tags by position, no union
  tag; `bv_base_set_`'s write in message form (no source form reaches it; see below).
- **rust** (agent): the same, in-process calls and subscription deliveries included (`bv_tagged`,
  `bv_untagged`, `bv_call_msg`, `bv_call_in`, `bv_reply_in`); the runtime's `call_fn` renamed
  `bv_call_fn`, which collided with a function named `call` (on `main` too).
- **Tests:** every expected message in the new forms (about 240 files, by a script reading each
  message's `op`/`re`/`ty`, the rest by hand); `one_slot_inside.test.js` gains the bracketed-`ty`
  refusal and a List of one and of two as an instance's arg; `list.test.js`'s matching cases
  renamed for positional tags; docs (`docs/CAM.md`, `USAGE.md`, two test docs).
- Rebased onto `main` 1351e849 (opre on erlang and rust): its new tests in the new forms, its
  `.mjs` loader with no wire edge. Full suite green (29973, opre 98), board 295.

**The second review's round** (`notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md`), on
js, browser, erlang and rust (erlang and rust by agents, merged in), opre and the board:
- **An op's args are always a list:** `op: [[5], 'f']`; `[5, 'f']` (a chain's step and an arg alike)
  and `[[], 'f']` refused `bad_op`; a call of none is its name. `ty` reduces `[T]` to `T` at every
  level: `ty: 'Integer'`, names-only `{ k: 'Integer' }`; `ty: ['Integer']` / `[{ k: … }]` refused.
- **A reply collapses, names-only included:** `re: { a: 1 }, ty: { a: 'Integer' }`;
  `re: [{ a: 1 }], ty: [{ a: … }]` refused as malformed. A one-value reply is told by its tag
  (`[v]` with `[T]`), a typed value's wire form included.
- **A declared type with only named fields present travels as their object** (`re: { dismiss, code },
  ty: ':Signal'`, `op: [[{ … }], 'f']` with `ty: ':Signal'`), in Lists and fields too; read back by
  the type's fields.
- **`$as`:** `op: [['Integer'], '$as'], ty: 'Type'` sent and read; the type out of its list refused
  `bad_op`, untagged `schema_required` (its exemption gone).
- **`cam: 'capture'`** replies the state map itself.
- **A List's elements are values, never tuples:** `[(1, 2)]`, `[(a: 1)]`, a held tuple in a List,
  and `List[(…)]` are compile errors (`checkListElements`, src/validate.js). Four tests that built
  Lists of tuples rewritten with declared types (`cam_test/get`, `object_put_get`) or the case
  dropped (`tuple_parens`, `tuple_spread`).
- **Lone Tuples, as they were:** a Tuple's entries alone in a call's args are the args
  (`Sink.put(o)` → `[[1, { k: 'a' }], 'put']`); in process, a packed Tuple kept as one value stays
  one, its shape its tag (`_bv_tuple_value`).
- **Tests:** every message in the new forms (about 300 files by two scripts reading each message's
  `op`/`re`/`ty` and its values by their tags, the rest by hand); refusal cases for a lone arg bare,
  `[[], f]`, a bracketed `ty`, named values alone in brackets, `$as` bare and untagged; docs
  (`docs/CAM.md`, `USAGE.md`, `opre/README.md`, two test docs). Full suite green (30001, opre 98),
  board 295.

Not changed, for the user:
- **Service and interface documents** keep the type notation (`re: ['Text']`, `['%t', 'List',
  ['Text']]`): a signature, not a message.
- **Running copies of `kanban/`:** `~/code/kulakanban` needs the new `kanban/bv/system/*.mjs` when
  this lands; a running bv board needs a restart.
- **`'Type'`** as `$as`'s arg's tag is a default (in the note).
- **A tuple held as a value** (a param typed to a shape, a tuple in a field, tagged `[{ … }]` there)
  sits against "a tuple is a form, not a type": kept as it was, the user's to settle.
- **Open in the note:** the browser host tags a non-scalar element (a rect) `Anything`.
- **erlang's `bv_base_set_`** looks unreachable (every inherited-cell write goes through
  `bv_ctx_set_`); and writing an inherited cell from a lambda, an `.each` callback or a constructor
  fails to compile ("only '*Type' variables support '<-'"), possibly a gap.

Follow-ups filed: `a-handler-s-reply-and-a-call-s-result-hold-one-value-bare` (To Do). The List
ticket `a-list-s-tag-is-its-elements-types-by-position` is folded in and closes with this one.

### Probed

The reply-shape report (`the-reply-shape-matrix-builds-through-each-target-s-compiler`'s, copied in
for the run and not committed): 3122 rows a target, built and run, `re` and `ty` matched. `main`
(1351e849) run with its own matrix (the old forms); the merged branch (fb95c905, before the List
check) with the matrix's wanted values in the new forms.

| Target | `main` passing | Branch passing | Worse | Better |
|---|---|---|---|---|
| js | 2686 | 2758 | 0 | 72 |
| erlang | 2151 | 2166 | 0 | 15 |
| rust | 1485 | 1583 | 0 | 98 |
| browser | 2693 | 2768 | 0 | 75 |

Rows better: forwarded and empty Lists, the instance's-function rows, rust's functions named
`call`. Rows failing on both: the report's own attribution of a program's build errors to rows
(erlang's `get(...)()` syntax and lambda-capture errors, rust's shared-code errors, all on `main`),
the report ticket's to settle. The matrix's rows send no args from outside: the arg forms are probed
by the suite's refusal and wire tests on every target. Not probed: opre (its project's tests, 98,
green).
