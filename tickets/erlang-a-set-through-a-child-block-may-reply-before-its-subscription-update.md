---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/commit/b713fdd8cabfb2a7ff17916905ded40cf528c93d
---
# erlang: a `$set` through a child class block may reply before its subscription update

`__tests__/classes/class_singleton.test.js`, "class blocks inherit by delegation — from outside":
after `$sub` (id 2) and `$set` (id 3) to `:Q:count`, a cell `Q` inherits from `P`'s block, the test
wants the update to id 2 first, then id 3's reply. In a full `npm run test` run (seed -1460366371)
erlang sent id 3's reply first:

```
-   "id": "2",
-   "re": 5,
+   "id": "3",
+   "re": "#<:Q:count>",
-   "ty": "Integer",
+   "ty": "*Integer",
```

It passes run alone (three runs). The parent block's notify and the child's reply leave by
different paths, so their order isn't fixed. Want: a defined order (the update before the write's
reply, as on js and rust) or a test that doesn't depend on one, decided by which the runtime
promises. Met readying `overloads-are-tuples-a-the-paren-syntax`, which changes no runtime.

## Done (on `t/overloads-are-tuples-a-the-paren-syntax`)

It failed in two full runs in a row (seeds -1460366371, -675499501), so it was settled there as a
red suite after a rebase. Cause: `Q` holds the forwarded subscription (`bv_forward_sub_`), so `P`'s
update reaches `Q` as `{bv_notify, …}`, before `P`'s reply to the write. `bv_base_set_local_` took
the reply and answered at once; `Q` wrote the update afterwards from its loop, racing the file
actor writing the `$set` reply. It drains its notifications after the reply (`bv_drain_notify_`):
a pair of processes' messages stay in order, so the update is written first, always.

## On `main` (2026-12-18)

Landed with `overloads-are-tuples-a-the-paren-syntax` (b713fdd8): `bv_drain_notify_` is on
`main`. Nothing of its own to do: no branch. `classes/class_singleton.test.js` on erlang, on
`main` (2bfac507), randomized: green three times (seeds -42679490, -123624358, 477040050).
