---
created: 2026-12-27
---
# Fix: A call line inside an `if` branch is taken as the branch's value

Found building `the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (2026-12-27); `main`
alike (the branch changes no front end).

Problem: a braced body parses each bare expression line as an `ImplicitReturn` (src/parser.js, the
braced body's fallback), not only its last. A function's body treats the ones before its last as
statements; an `if` branch doesn't: src/bare_calls.js (`asStatement`) demotes only a branch's last
line, and only a writer, and the JS codegen's branch (`genIfBlockStatements`) assigns every
`ImplicitReturn` to the branch's value.

```brevity
use Storage
step! = (h Text) -> {
  if (h != "") {
    Storage.put!("head", h)      \ _if0 = one(put!'s reply): replies nothing, so it throws
    Storage.put!("blobs", h)     \ '_': the destructure got 0 values for 1
    n <- 1
  }
}
```

Problem: nested in a loop's `if`/`else`, too, a Map cell's writer computes the new Map and drops it:

```brevity
repeat while i < 3 {
  if (c) { todo <- List.append(todo, l) } else {
    k Text = kept as Text
    texts.put!(s, k)             \ _ifv_n0 = _bv_map_put(texts, s, k): texts unchanged
  }
  i <- i + 1
}
```

A class instance's writer in the same place runs (its call isn't taken to one value), so only some
receivers show it.

Expect: the tree should say once which line is a value (memory/compiler.md, "One rule, decided
once"): a line that isn't its body's last is a statement, in a branch as in a function.

Done when: each shape runs on every target, with a runtime test (a service's writer that replies
nothing, a Map cell's `put!`, in a branch and a nested branch, not last), and
`site/board/board.bv`'s workarounds (`take!`, `texts <- Map.put(…)`) may go back to the plain
spelling.

## Closed (2026-12-29)

Merged into `each-target-decides-where-a-body-ends`.
