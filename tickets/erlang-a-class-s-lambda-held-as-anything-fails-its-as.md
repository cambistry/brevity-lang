---
created: 2026-12-28
---
# Fix: Erlang: a class's lambda held as `Anything` fails its `as`

Found in the third review of `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`;
the same on `main`.

Problem:

```brevity
take = (v Anything) -> v
C = () -> *{
  own = (v Anything) -> v
  @x = {
    g = take((k Integer) -> k + 1)
    h = g as (Integer) -> (Integer)
    return h(4)
  }
  @cap = (n Integer) -> {
    g = take((k Integer) -> k + n)
    h = g as (Integer) -> (Integer)
    return h(4)
  }
  @mine = {
    g = own((k Integer) -> k + 1)
    h = g as (Integer) -> (Integer)
    return h(4)
  }
}
@x = { c = C()
  return c.x() }
```

| Shape | `main` js | `main` erlang | rust | branch js | branch erlang |
|---|---|---|---|---|---|
| `x`: given to the file's `take`, `as`, called | error | error | `re: 5` | `re: 5` | error |
| `cap`: the same, capturing a param | error | error | `re: 5` | `re: 5` | error |
| `mine`: given to the class's own `own` | error | error | `re: 5` | `re: 5` | error |

Given and not called back (`g = take(…); return 1`) replies on every target. The fault is
`bv_call_failed` (an `as` failing inside the child's call, `bv_call_self_`), in `c.x()`. The class
sends its lambda as `{bv_dyn, <<"#<", (bv_from_(<<":x:@0">>))/binary, ">">>, Ty}`, at the class's
own path. At file level the same shape replies `5` on erlang, named or positional. Likely where
the `$as` or the callback to that address lands: compare with how a file-level lambda's `$as` is
answered (`bv_fn_op_`, `bv_rooted_send_`). Bears on
`the-tree-carries-each-node-s-sending-scope-and-each-actor-s-root-path`.

Expect: each replies `5` on erlang too, as on rust.

## Closed (2026-12-29)

Merged into `erlang-doesn-t-read-a-function-value-s-own-type`.
