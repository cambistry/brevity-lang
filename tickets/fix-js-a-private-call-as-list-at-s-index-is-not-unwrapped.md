---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/6aeba5ce09c7d4f3e6e8f2ba4b2da61e82327c89
---
# Fix: js passes a private call's reply whole as `List.at`'s index

Found in `the-board-grabs-drops-and-moves-a-card`, in `kanban/bv/__main__.bv`:

    grabbed <- List.at(cards, rowOf(slugAt(col), List.size(cards)))

compiles to `_bv_list_at(cards__1, Number(BvObject.pack(await this.#selfSend([…], "~rowOf"))))`:
the reply is packed but never taken (`BvObject.one`), so the index is `NaN` and `List.at` gives
null. Bound first (`row Integer = rowOf(…)`, then `List.at(cards, row)`), it's right.

Done when: a private function's reply as a namespace call's arg is its value, on every target
(a test), and the full suite is green. Check what else nests a private call's reply unwrapped.

Also (`the-board-filters-its-cards`): `List.filter(all) (s Text) { matches(s) }`, a lambda whose
value is a private call's reply, failed with no message once a filter was set; a loop binding
`hit Boolean = matches(s)` is right.
