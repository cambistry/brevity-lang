---
created: 2026-12-16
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
