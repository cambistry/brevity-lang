---
created: 2026-12-15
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
