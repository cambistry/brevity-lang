---
created: 2026-12-17
---
# Erlang and rust: a local function named as a class's function calls the class's

Found working `an-actor-returned-by-a-function-and-bound-to-text-isn-t-asked`; the same on `main`
(a8904869).

```brevity
Reader = *() -> {
  mk = (n Integer) -> n * 10
  @read = (n Integer) -> mk(n)
}
@handler = (n Integer) -> {
  mk = (m Integer) -> m + 1
  k = mk(n)
  return k
}
```

`handler(1)`: js replies `2`. Erlang replies `ex: { handler: 'error' }` (`badmatch, {error, <<"~mk">>}`
in `self_send`: the handler's local is called as the op `~mk`, a function no file actor has);
rust replies `ex: { handler: "'k': the destructure got 0 values for 1" }`. Renaming the class's
`mk` makes both reply `2`: the class's private function names leak into the file actor's.

Want: a local function is called as itself whatever another actor in the file names its own
functions, on every target, with a runtime test.
