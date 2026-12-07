---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-binds-a-local-lambda-as-a-closure
---
# rust: a local lambda is bound as a closure, not only inlined

From review of `rust-a-lambda-called-as-a-handler-s-tail-is-unbound` (accepted 2026-12-06).

Rust emits no `let f` for a local lambda (`f = (j Integer) -> j * 2` in a handler). Each call is
inlined into a typed bind (`handleTypedAssign_FunctionCallExpr`), and that ticket extended the
inlining to a reply's calls (`inlineLocalCall`, src/codegen/rust/handlers.js). Wherever the call
isn't inlined, it goes out as `self.call_fn_at(…, &f, …)` with no `f` bound, and rustc fails
(`cannot find value 'f'`):

- the call's type can't be inferred (`inlineLocalCall` returns false and falls through);
- a recursive local lambda (excluded from inlining);
- any other place a call is written that no inlining path covers.

- An inlined lambda's param converts its arg from a `Value` only when it recognises the arg's
  form (`paramArg`, src/codegen/rust/statements.js: an own call, or generated code starting
  `self.state.get(`/`self.refs.get(`), from `rust-an-inlined-lambda-s-arg-from-a-private-call-mistypes`
  (accepted 2026-12-06). Any other arg yielding a `Value` still mistypes.

Fix the general path: a local lambda bound to a name is a value in rust's handler (a closure, or
the lambda's address as js and erlang hold it), so every call of it finds it. Then decide whether
the inlining stays as an optimisation or goes.

Tests: each case above on rust (js and erlang run them), in `__tests__/functions/`.
