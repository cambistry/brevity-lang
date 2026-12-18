---
created: 2026-12-17
---
# A remote class returned by a function, bound typed, is asked: a runtime test

Follow-up of `an-actor-returned-by-a-function-and-bound-to-text-isn-t-asked`, after
`js-a-remote-class-made-in-a-lambda-errors` lands.

```brevity
use Store = "./store" as *(name Text) -> {
  get () -> (Text)
}
@go = (n Text) -> {
  mk = (m Text) -> Store(name: m)
  s = mk(n)
  t Text = s
  return t
}
```

On `t/an-actor-returned-by-a-function-and-bound-to-text-isn-t-asked`, erlang and rust send
`$as: Text` to `./store:1` (`main`: erlang replies the address as Text, rust doesn't build). js
errors before the `$new`: the lambda captures `Store` as a local, the bug
`js-a-remote-class-made-in-a-lambda-errors` fixes (in Review).

Want: once both have landed, a runtime test on every target that `go` asks the made actor
`$as: Text` and replies its answer.
