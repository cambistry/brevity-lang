---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/commit/d24d2b162f95ee737f0ab9d0558aa6577ff837b0
---
# Opre: an op's args travel as a call object

From `revise-op-structure` (the user, 2026-12-15). This reverses the `op` column of
`notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md` ("the element before a name is its arg
tuple, always an array"). That note's rules for `re` and `ty` stand. Scope: the one-step message
opre sends today. Chains and `$tap` remain a proposal (`notes/opre-call-objects-and-tap-2026-12-15.md`),
not part of this ticket.

## Why

A one-slot tuple is its value everywhere (`notes/opre-one-slot-inside-2026-12-10.md`), but
`f(5)` travels as `op: [[5], "f"]`. Brevity has no spelling for the bracketed one-slot tuple
`(5)`, so the second param list can't represent it directly. To fix this, mark the call instead
of the value.

## The rule

`op` takes one of two forms:

- **No args:** the bare name, as now. `op: "fn"`.
- **With args:** a one-key object, its key the function's name, its value the arg tuple,
  collapsed exactly as `re` is.

| Call | `op` | `ty` |
|---|---|---|
| `f()` | `"f"` | none |
| `f(5)` | `{ f: 5 }` | `"Integer"` |
| `f(1, 2)` | `{ f: [1, 2] }` | `["Integer", "Integer"]` |
| `f(1, k: 2)` | `{ f: [1, { k: 2 }] }` | `["Integer", { k: "Integer" }]` |
| `f(k: 1)` | `{ f: { k: 1 } }` | `{ k: "Integer" }` |
| `f([7])` | `{ f: 7 }` | `["%t", "List", "Integer"]` |
| `f(signal)` | `{ f: { dismiss, code } }` | `":Signal"` |
| `$as` Integer | `{ $as: "Integer" }` | `"Type"` |

- **A names-only arg tuple is its object,** with no square bracket around it.
  `[{ k: 1 }]` as an arg tuple is refused, as it is in `re`.
- **Long forms are refused:** `{ f: [] }` (a call with no args is `"f"`) and `{ f: [x] }` (a
  bracketed one-slot tuple, refused as `re: [x]` is).
- **`ty` is unchanged by this ticket:** it describes the arg tuple, reduced as a reply's is.
  Check that a one-slot arg's `ty` collapses today (`"Integer"`, never `["Integer"]`). If it
  doesn't, fix it here.
- **Forms that look alike are told apart by `ty`,** as in a reply. `f([7])` and `f(7)` are both
  `{ f: 7 }`. `f(signal)` (a names-only declared type's value as one positional) and
  `f(dismiss:, code:)` are both `{ f: { dismiss, code } }`, the first tagged `":Signal"`, the
  second with its names' tags.
- **An object in `op` with more than one key is refused** as malformed. The form is reserved for
  parallel requests.

## Work

- Every target's one wire crossing (js, erlang, rust, browser) and `opre/` (`opre.mjs`, the
  `.mjs` actors' view: `msg.op[0]` as the arg list goes; see `opre/README.md`, line 45).
- The opre fixtures, the reply-shape matrix's `wire` messages, every test that writes `op`.
- `opre/README.md` updated to the rule.
- A note in `notes/` with the rule before this ticket closes, superseding the `op` column of the
  12-11 note.

## Watch for

- **An array `op` is refused** until chains are built. It is today's form, and the 12-15
  proposal reserves it for a chain, so accepting it would quietly keep the old form alive.
- **The key is data:** the function's name read from a decoded object. Read it as an own key
  (`Object.keys(op)` and a length check, never `for…in`, never a lookup on a prototype-bearing
  object), so a name like `__proto__` or `constructor` can't reach anything but dispatch.
- **The key is one of the receiver's own methods,** so each target dispatches on it as it does on
  the bare name today, an unknown one refused as now. Only the one-key check is new: an object
  with extra keys is refused, never decoded by a form that drops them.
- **The browser host's event route** (`src/codegen/browser/runtime.js:1278`,
  `op: [[buildEventValue(ev)], selector]`) becomes `op: { [selector]: event }`, `ty: "HTML:Event"`.
- **The refusals reply as errors,** each saying what was malformed: two keys, an empty or
  bracketed one-slot arg tuple, an array.

## Decisions

- **The refusal codes** (a default, 2026-12-15; the ticket asks only that each say what's
  malformed): an array `op` is `bad_op`, as a malformed op was; an object of no key or several
  `op_keys`, keyed `op`; `{ f: [] }` `op_no_args`; `{ f: [x] }` `op_one_bracketed`, whatever its
  tag (a List of one travels as its element, so `[x]` is never one value's form).
- **Where:** at each target's crossing, as the ticket's Work names. Inside, each runtime holds a
  call as `[args, name]`; the values tickets rework that hold.

## Done

On `t/opre-op-args-as-a-call-object`, rebased onto `main` 5e367f58 (both values tickets; the overloads in parens, whose new
`clause_lists` test and `USAGE.md`'s example take the call object): the
crossings are the values tickets' (`bv_off_wire` calls `bv_in_msg`; the rust writer is
`bv_op_out`, then `to_wire`). The rule in
`notes/opre-op-call-object-2026-12-15.md`, superseding the `op` column of the 12-11 note.

- **js** (src/codegen/javascript/runtime/wire.js): `_bv_op_in` (wire to held, or the refusal) and
  `_bv_op_out` (held to wire, idempotent). An actor's public `receive` is its host's entry: it
  translates, refuses there, and hands on to `_receive`, which every internal delivery calls (a
  child, a held actor, the outer chain, self); its posts leave through `_bv_op_out`
  (`#_withReplyFrom`). A child's `post` reaches its parent's `receive` as a wire message.
  `_bv_message_map` reads a call object's args by `ty` (the wire text's lexemes).
- **erlang:** `bv_take_wire_` after the one decode (`bv_op_in_`, the refusal written there);
  every line out through `json_line_` (`bv_op_out_`), the fault line on stderr apart.
- **rust:** `Actor::bv_off_wire` at the three decode sites (`bv_op_in`, the refusal sent there);
  `bv_op_out` in the writer thread.
- **browser:** the page's bus holds `[args, name]`: `inward` translates in, an actor's and the
  host's handlers out. The event route reaches its handler as `{ <selector>: event }`, tagged
  `HTML:Event` (asserted in `__tests__/html/event.dom.test.js`). Posts cross from the page as wire
  text, as messages in do (Playwright's serializer drops an own `__proto__` key).
- **opre:** `host.mjs` hands `File` and `Dir` the held form (they reply only); a fault's log
  entry keeps its message as the wire has it (`recordFault`, every target's); the board's system
  actors (`kanban/bv/system/*.mjs`) and the opre fixtures read the call object;
  `opre/README.md` to the rule.
- **The key is data:** read as the object's one own key on every target. Copies that assigned keys
  (`_bv_sorted`, the browser host's address and tag rewrites, the harnesses' `normalizeBigInts`)
  define them, so a `__proto__` key stays a key (`__tests__/exceptions/unhandled.test.js`: a call
  named `__proto__`, `constructor` or `toString` is unhandled, on every target).
- **Tests:** 2361 messages rewritten by a codemod (`[[a], 'f']` to `{ f: a }`, `[[a, b], 'f']` to
  `{ f: [a, b] }`, `[[], 'f']` to `'f'`); the refusals in `__tests__/cam/one_slot_inside.test.js`
  (an array, two keys, `{ f: [] }`, `{ f: [x] }`, a tag in brackets), each on every target; the
  reply-shape matrix's `wireMessage` builds the call form (`_bv_op_out`) and checks each row's
  message by `_bv_op_in`.
- **`ty` unchanged:** a one-slot arg's tag collapses on every target (`'Integer'`, checked by the
  existing one-slot tests).
- Each runtime's held-form checks (`_bv_malformed`, `bv_bad_wire_`, `bv_bad_args`) stay general
  over several arg tuples: no array reaches them from the wire, and chains, when built, are the
  12-15 proposal's.

### Probed

The reply-shape report (`npm run report:shapes`), on a scratch worktree of `main` 11e0df69 and on
the branch rebased onto it (`--against` main's): 4617 rows, each shape in its places (handler and file level, a
class's function, a lambda; bare, named and as a function's whole value; typed and untyped binds;
guard and tail; positional and named args; deferred), compiled and run, each row's request
crossing as the call object.

| Target | `main` | branch | Rows that differ |
|---|---|---|---|
| js | 4373 of 4617 | 4373 of 4617 | none |
| erlang | 4050 of 4617 | 4050 of 4617 | none |
| rust | 3365 of 4617 | 3365 of 4617 | none |
| browser | 4415 of 4617 | 4415 of 4617 | none |

Every row fails or passes alike, with the same reply or error. The failing rows are `main`'s
existing gaps, not this ticket's. The refusals (an array `op`, two keys, `{ f: [] }`, `{ f: [x] }`)
are compared nowhere on `main`, which reads the old form: they run in
`__tests__/cam/one_slot_inside.test.js` on every target. Not probed: chains and `$tap` (the 12-15
proposal, out of scope).
