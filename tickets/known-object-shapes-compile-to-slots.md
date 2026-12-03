---
created: 2026-12-02
---
# A known Object shape should compile to slots, with no container

Fourth of the Object model's tickets (`notes/object-model-2026-12-02.md`). After
`an-object-is-unpacked-by-its-shape-or-ty` and `object-put-and-get-take-a-computed-key`.

Today: every local call, destructure and lambda passed to a List function packs an Object and
unpacks it (`BvObject.pack` and `BvObject.one`: 66 and 41 sites in the generators, the List
preamble's callbacks among them). An Object is a container wherever it appears.

Want:
- A value whose shape is known (a call's arguments, a reply of known shape, a declared type, an
  anonymous shape) is passed and read as its values: no container is built.
- An open `Object` is a container, as today.
- Where the type widens (a shaped value passed or stored as `Object`), slots become a container.
  Where it narrows (a destructure, a typed param, `as`), the container is checked and becomes
  slots.
- Nothing branches on the representation at runtime: each site's type says which it has.

Find first: how many pack/unpack sites have a known shape, and a measurement of a call's cost
before and after on each target (a small benchmark of local calls and destructures).

Done when: no site with a known shape builds a container on js, erlang or rust, the measurement
is recorded in the ticket, and the full suite is green.

## Measurement (2026-12-02)

Benchmark: `@bench(20000)` folds `step` over a list; each `step` calls `pair(x)` (a reply
`(n, double: n * 2)`), destructures it, and calls `add`. 60,000 local calls, 20,000
destructures. Time for the op, warm, three runs:

| target | ms |
|---|---|
| js | 316–330 |
| erlang | 7 |
| rust | 358–369 |

js profile (self time, ~1,000 ms busy over 4 runs): message machinery ~70%: `#dispatch` 121,
`#selfSend` 118, `receive` 102, tag checks (`_bv_is_list_tag`, `anyTag`, `_bv_type_name`) 213,
`_bv_text_map` (escaping every reply's Text) 89, `_bv_unwire_reply` 68. Containers ~15%:
`pack` 42, `byTy` 70, `tags` 19, `isMap` 42.

Rust's own call is the same path: `self_send` → `handle_op` (a match over every op) with JSON
`Value` args, a `bv_as` on each param and BigInt↔Value conversions.

## Survey

On all three targets an own-function call is a message to self: args packed into an op, packed
again on receive, the reply built as a container, then packed and `one`d by the caller. Its
shape is known at all four. Rough counts of container sites with a known shape (js / erlang /
rust): own call and reply unpack 27 / 26 / 23; reply building 12 / 9 / 4; param unpack 3 / 4 / 6
(known only on self-dispatch); destructure 4 / – / 5; lambdas and List callbacks 9+preamble / 14 /
3. Open (stay containers): child, actor and dependency sends 10 / 18 / 9, subscriptions, `as`,
`has`, Object-typed values.

## Decision (2026-12-02)

The user: A. "This is about the data shape. Direct call optimization will be a separate epic"
(`own-function-calls-are-direct`). Slots at the known-shape sites; an own call stays a message
to self. The measurement above stands as the baseline; re-run it after.

## Progress (2026-12-02)

On `t/known-object-shapes-compile-to-slots`, full suite green (18,495). Each own call whose
function has one reply shape is marked (`replyShape`, `src/call_types.js markReplyShapes`), and
on js, erlang and rust:
- a one-value reply is read from the reply's values as they come (js `(reply)[0]`, erlang
  `hd(self_send_re(…))`, rust `.reply_one()`), with no Object built;
- a destructure of a reply of known shape reads its slots from them (positionals, then the named
  ones' map);
- a List function's callback takes plain values and gives one (js `_List` contract; erlang
  `self_send_re`); a closure, whose contract takes an Object, is adapted at that one point.

Benchmark after: js ~315 ms, erlang ~7 ms, rust ~350 ms (before: ~320, 7, ~360).

Not done, each a contract or a representation rather than a call site:
- A function's own entry still takes and gives an Object: js `#xFn(_s) → BvObject.pack(re)`,
  rust `X_fn(&BvObject) -> BvObject`, erlang's `{[V], #{}}` replies, a closure's `_s`. Plain
  args in and plain values out is the direct entry of `own-function-calls-are-direct`.
- A value of an anonymous shape held in a name (`p = (1, n: 2)`) is still a container on every
  target; slots there means splitting it into its values wherever it's used.

## Blocked

Waits on the user: land the call-site slots now, or hold them for the rest?
- Leaning: land now. The entry contracts go to `own-function-calls-are-direct`. The anonymous
  shapes held in names get a follow-up ticket (Inbox).
- Or: do the anonymous shapes held in names here before landing.

The work is committed on `t/known-object-shapes-compile-to-slots` (WIP), and the suite is green.
Next, if it lands: file the follow-up, write the "Done when" exceptions into this ticket, then
`node kanban/land.mjs known-object-shapes-compile-to-slots --message <file> --test "npm run test && npm run test:opre && npm run test:board"`.
