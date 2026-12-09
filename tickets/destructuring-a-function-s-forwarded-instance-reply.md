---
created: 2026-12-08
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
