---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/f7ef4b2c21431e61d8fa40f419c60adb8b7504bc
---
# Fix: a lambda's captures are shared by overlapping calls of its function (js)

Found fixing `fix-can-t-move-a-ticket-from-review-to-done`. In `kanban/bv/model/lists.bv`, before
that fix:

```brevity
keep! = (status Text, l Lines | null) -> {
  rest List[Held] = List.filter(kept) (h Held) -> { h.status != status }
  ...
}
```

compiles (js, through opre) to a filter whose lambda gets `status` through an instance field:

```js
_List.mapAsync(this.#b_kept, (async (...a) => ... this.#selfSend([a, (this.#_cap__lambda_2_status = status__1, "~_lambda_2")], ...)))
```

Each element's call is awaited, so two `keep!`s in flight (a move writes two lists, and each
change arrives as its own push) both write `#_cap__lambda_2_status`, and one's filter can run with
the other's `status`. A capture belongs to the call that made the lambda: it should travel with
it (in the message, or a closure), never in a field the function's other calls share.

Possibly the cause of `fix-a-list-map-lambda-reading-captured-lists-gives-null` (a captured
local read as `null` in a `List.map` lambda): check that one once this is fixed.

Seen beside it: an `if` used as a statement compiles to `await (async () => { … })()`, so every
`if` yields to other messages. That widens windows like this one; a statement `if` needs no
async wrapper.

Test on js, erlang and rust: two overlapping calls of one function, each capturing a different
value in a lambda that awaits, each reply reflecting its own value.
