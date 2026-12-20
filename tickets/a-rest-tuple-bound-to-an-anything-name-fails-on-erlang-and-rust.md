---
created: 2026-12-20
---
# A rest tuple bound to an Anything name fails on erlang and rust

```brevity
allOf = (...ys) -> { return ys }

@typedPos = (n Integer) -> {
  v Anything = allOf(n, "y")
  return v
}
```

js `[3, "y"]`; erlang `ex: 'v': the destructure got 2 values for 1`; rust doesn't build (E0308,
`expected Value, found BvObject` at `BvObject::tagged(&_re, …)`). With named args (once a lone rest
takes them), erlang replies `3`. `main`. The untyped bind is
`js-a-private-function-s-rest-tuple-bound-to-a-name-goes-out-as-its-pack`. Want `[3, "y"]` (tagged by
its shape) on every target.
