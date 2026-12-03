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

## Blocked

Waits on the user: the scope. The ticket's premise ("the cost is the container") doesn't hold:
on js containers are ~15% of a local call; message dispatch for an own call is most of it.
Slots at known-shape sites, with own calls still dispatched, gain little.

Options:
- A. As written: slots at the known-shape sites, own calls still messages to self. Modest gain.
- B. Own-function calls become direct calls: each function gets a slot entry (plain args in,
  plain values out) beside its dispatch entry, which stays for the wire, inherited and outer
  calls. The largest known-shape group (own call, param unpack, reply build, reply unpack)
  goes in the same change. Then List callbacks and closures call with plain values.
- C. B as its own ticket, ahead of this one; this one keeps the remaining sites.

Leaning B: it's where both the time and most of the known-shape sites are.

Done: the benchmark (scratchpad, not committed) and the survey above. Next: the chosen scope;
re-run the benchmark after.
