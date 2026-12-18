---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-and-rust-a-local-function-named-as-a-class-s-function-calls-the-class-s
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

## Done

On `t/erlang-and-rust-a-local-function-named-as-a-class-s-function-calls-the-class-s`.

- Cause: erlang and rust route a call through `actorFnNames` before a local function, and the
  file actor's set held every actor's private functions (a class's `mk` among them), so the
  handler's local `mk` was sent as `~mk`. The front end binds it right (the local); js routes it
  so.
- The file actor's set holds its own private functions. A class's body adds, beside its own, those
  of the actors it's declared in and each one's class block's, which its base runs for it
  (`forwardFns`): `enclosingFnNames` (src/codegen/fn_signature.js), used by both
  (`genChild…`, erlang src/codegen/erlang/program.js; rust src/codegen/rust/handlers.js). Taking
  every actor's in a class (the first try) left the same collision between two classes; taking only
  the file actor's (the second) broke a class declared in another, and a subclass reaching its
  parent block's functions (`class_qualified`).
- Test on every target, `classes/function_names_apart.test.js`: a handler's local named as a
  class's function; a class's local named as another class's; the class's own call still reaches
  its own. All of `__tests__/classes` green on erlang and rust (2328), the full js project too.

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| handler local `mk`, a class's private `mk` | `2` / `ex: error` / `ex: destructure` (ticket) | `2`, all |
| a class's (`Writer`) local `mk`, another class's `mk` | not run (the same set) | `3`, all |
| a file private function's local `mk` | not run | `4`, all |
| a lambda's local `mk` in a handler | not run | `5`, all |
| `Reader().read(2)`, the class's own `mk` | `20` | `20`, all |
