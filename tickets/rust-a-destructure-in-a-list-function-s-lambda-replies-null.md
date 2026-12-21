---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-destructure-in-a-list-function-s-lambda-replies-null
---
# rust: a destructure in a List function's lambda replies null

Follow-up of `a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args`.

```brevity
mixed = () -> (7, b: "y")

@go = { List.map([1], (i Integer) -> {
  x, b: y = mixed()
  return x
}) }
```

js replies `[7]` (and erlang); rust `ex: "as Integer: got null"`, on `main`. A forwarded reply in a
List lambda (`List.map([1], (i Integer) -> g(mixed()))`) lowers to this destructure and fails the
same way. Want: the destructure's values on every target, tested.

## Done

rust generated a destructure of a function's reply in a List function's lambda by a case of its
own, which read every name as a key. A positional one was null. That case is gone: the
destructure goes through the body's statement path, by position and by key. Test:
`__tests__/destructure/in_a_list_function_s_lambda.test.js`.

The forwarded shape, `List.map([1], (i Integer) -> g(mixed()))`, is refused on `main` on every
target. It's `a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args`
(Queued), whose table has its rust row, to pass once this lands.

### Probed

Each shape run as its own step. `main` is 0c6eea833.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `x, b: y = mixed()` in `List.map`, reply `x` | 7 | 7 | fails | 7 | 7 | 7 |
| `x Integer, b: y Text = mixed()`, typed | `['8y', '9y']` | same | fails | same | same | same |
| `x Integer, y Integer = pair()`, two positionals | 12 | 12 | `as Integer: got null` | 12 | 12 | 12 |
| in `List.filter`, the test as its tail | 1 | 1 | `as Integer: got null` | 1 | 1 | 1 |
| `a: p, b: q = named()`, named only | 3 | 3 | 3 | 3 | 3 | 3 |
| in a local function, not a List function's lambda | 8 | 8 | 8 | 8 | 8 | 8 |

The browser target passes the test file on the branch. Not probed: a destructure of a call on an
instance, or of another actor's reply, in a List lambda.
