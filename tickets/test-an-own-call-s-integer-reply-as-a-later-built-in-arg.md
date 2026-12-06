---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/test-an-own-call-s-integer-reply-as-a-later-built-in-arg
---
# Test an own call's Integer reply as a later built-in arg

From review of `fix-js-a-private-call-as-list-at-s-index-is-not-unwrapped` (`6aeba5ce`). Its
headline case, `List.at(cards, rowOf(…))`, compiled to `Number(BvObject.pack(…))`: the reply
packed, never taken, so the index was `NaN` and `List.at` gave null. The fix commit found it
already right on every target, but added no test for it.

`__tests__/functions/own_call_as_built_in_arg.test.js` covers an own call's List reply
(`List.size(parts("x,y"))`) and a Text reply as a first arg (`Text.before(name(), "-")`). Not
an Integer reply as a later arg, which takes its own conversion.

Want: one more case there, an own function's Integer reply as `List.at`'s index:

```brevity
xs List[Text] = ["a", "b", "c"]
row = () -> 1
@at = {
  t Text | null = List.at(xs, row())
  return t
}
```

Done when it replies `"b"` on js, erlang and rust, and the full suite is green.
