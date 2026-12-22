# Plover: an op's args travel as a call object — 2026-12-15

The user, 2026-12-15 (`revise-op-structure`). Supersedes the `op` column and the `op` rule of
`plover-op-args-bracketed-re-collapsed-2026-12-11.md` ("the element before a name is its arg tuple,
always an array"). Its rules for `re` and `ty` stand. Scope: the one-step message. Chains and
`$tap` stay the proposal of `plover-call-objects-and-tap-2026-12-15.md`.

## Why

A one-slot tuple is its value everywhere (`plover-one-slot-inside-2026-12-10.md`), yet `f(5)`
travelled as `[[5], "f"]`: an arg tuple bracketed, a form Brevity has no spelling for (`(5)` is
`5`), so a second param list couldn't take the message as it is. Marking the call, not the value,
lets the args collapse as a reply does.

## The rule

`op` is one of:

- **The bare name,** for a call of no args: `"f"`.
- **A one-key object,** its key the function's name, its value the arg tuple collapsed exactly as
  `re` is: one positional its value, names only their object, else the array of positionals with
  the named part last.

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

- **`ty` describes the arg tuple, reduced as a reply's is.** Forms alike on the wire are told apart
  by it, as in a reply: `f([7])` and `f(7)` are both `{ f: 7 }`; `f(signal)` and
  `f(dismiss:, code:)` are both `{ f: { dismiss, code } }`, one tagged `":Signal"`, the other with
  its names' tags.
- **Refused, each as an error naming what's malformed** (`ex: { <name>: <code> }`, keyed `op` where
  no one name is read):

  | `op` | Code |
  |---|---|
  | an array (`[[5], "f"]`; reserved for a chain) | `bad_op` |
  | an object of no key or of two or more (reserved for parallel requests) | `op_keys` |
  | `{ f: [] }` (a call of no args is `"f"`) | `op_no_args` |
  | `{ f: [x] }` (a bracketed one-slot tuple, as `re: [x]` is refused) | `op_one_bracketed` |

- **The key is data:** read as the object's one own key, never by a lookup that reaches a
  prototype, and dispatched as the bare name is, an unknown one refused as before.

## Where it applies

At each target's crossing: where a message leaves the process and where one comes in. A runtime
holds a call as it likes inside.
