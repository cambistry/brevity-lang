---
created: 2026-12-24
---
# Fix: A class naming a file function by reference errors

Found probing `the-front-end-types-once`, and named in its send-back; on `main` too.

Problem:

```brevity
larger = (a Integer, b Integer) -> a > b
plus = (x Integer, i Integer) -> x + i
Bx = (n Integer) -> *{
  ov = (f (Integer, Integer) -> (Integer)) -> over([n, n], &f)
  @o = { return ov(&plus) }
  @s = { return List.sort([n, n + 5], &larger) }
}
@inClassParam = { return Bx(3).o() }
@inClassSort = { return Bx(3).s() }
```

| | js | erlang | rust |
|---|---|---|---|
| `inClassSort` | `ex: error` | `ex: error` | `[8, 3]` |
| `inClassParam` | `ex: error` | `ex: error` | `ex: error` |

`main` and `the-front-end-types-once` alike. The `&` is settled in the front end there
(`FnRef.reaches` is `function`); each codegen then sends to its own actor's op by the name
(`actorFnNames`), and a file function named from a class isn't one: it's an enclosing actor's, as a
call of it is (`outerFnCall`, src/outer_reads.js).

Expect: `inClassSort` replies `[8, 3]` and `inClassParam` `[3, 4]` on every target. The front end
should mark the reference as reaching an enclosing actor's function, as it does a call, and every
target read that.

Works today: given a local lambda instead (`add = (x Integer, i Integer) -> x + i`, `ov(&add)`), all
three reply `[3, 4]` on the branch.

## Closed (2026-12-29)

Merged into `a-class-can-t-use-the-file-s-function-as-a-value`.
