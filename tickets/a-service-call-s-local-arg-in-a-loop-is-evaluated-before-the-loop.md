---
created: 2026-12-28
---
# Fix: a service call's local arg, in a loop, is evaluated before the loop

Found building `the-brevity-board-s-copy-outgrows-localstorage`; `main` (44f214efb) has it.

Problem: on the browser target, a local function's call written as a service call's arg, inside a
`repeat` body, is compiled ahead of the loop: it reads the loop's names before they're bound, and
the function fails with `ReferenceError: k is not defined`.

```brevity
use HTTP
url = (k Text) -> "/#{k}"
got *List[Text] = []
keep! = (k Text, t Text) -> { got <- List.append(got, "#{k}=#{t}") }
run! = () -> {
  ks *List[Text] = ["a", "b"]
  repeat while not List.empty?(ks) {
    k Text = List.first(ks) as Text
    ks <- List.slice(ks, 1)
    keep!(k, HTTP.get(url(k)))
  }
}
```

The compiled `run!` binds `url(k)` (`asraw1_a__1`) before its `while`. `HTTP.get("/#{k}")`, with
no local call, rightly stays in the loop, and so does `keep!(k, twice(url(k)))` (two local calls, no
service): only a local call under a service call's arg is hoisted.

Worked around in site/board/board.bv by binding the URL in the loop first.

Expect: a call's arg is evaluated where the call is written.

## Work

1. The hoist found and fixed.
2. A runtime test (dom: a service the page has) of the shape above, and the same shape on every
   target with a service it has.

## Closed (2026-12-29)

Merged into `in-the-page-a-call-isn-t-its-value`.
