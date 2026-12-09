---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/destructuring-a-function-s-forwarded-instance-reply
---
# Destructuring a named value from a function that forwards an instance's reply

Found probing `a-named-reply-of-a-function-replied-instance-as-a-function-s-value`. On `main`, on
every target, a compile error:

```brevity
Counter = *(n Integer) -> {
  @get = () -> value: n
}
tp = (c Counter) -> { return c.get() }      \ or `{ c.get() }`, or `{ v = c.get(); return v }`
@go = { :value Integer = tp(Counter(10)); return :value }
\ Cannot destructure 'value' from 'tp()' — only some of its paths return it
```

The reply of `tp` forwards `c.get()`'s whole (src/as_check.js binds it as a Tuple and spreads
it), and the shape check (src/validate.js, "only some of its paths return it") doesn't read the
forwarded call's shape (the class's method, `classMethods`) for the spread. Want: the shape read
from the call forwarded, so the destructure compiles and binds `value`; tests on every target.

## Done

- Built on `no-type-is-a-compile-error-everywhere` (decision (b): a reply of one call is that call's
  reply), whose `returnShapes` forward resolver gives a forwarding reply the call's shapes. It
  followed calls on own functions only; `forwardFrom` (src/validate.js) follows a call on a
  receiver too, resolved by the receiver's type where the call is written (`resolveCall`'s
  `objType`, from the forwarding function's params, binds and its actor's cells).
- The third form, `{ v = c.get(); return v }`, is refused under `no-type`'s rule ("'v' needs a
  type"): a named reply bound untyped. Its typed spelling, `v (value: Integer) = c.get()`,
  compiles and is tested.
- `functions/forwarded_reply.test.js`, every target: by `return`, as the value, bound, an
  inherited method, a positional pair (`x Integer, y Integer = tq(Box())`), from a cell.
