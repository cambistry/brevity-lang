---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-inliners-drop-statements-they-don-t-generate
---
# Rust: inliners drop statements they don't generate

Found on `a-bind-of-a-value-nothing-types-is-a-compile-error`. The rust target inlines a local
function's body at its call in several places, each with its own loop over the body's
statements, and each silently skips a statement kind it has no case for. A destructure in the
body (`a, b = g()`) was dropped, and its names then read unbound (`cannot find value 'b'`):

```brevity
exact = (g Function) -> {
  a, b = g()
  return b
}
@exact = {
  x Integer = exact(&two)    \ rust: b not in scope
  return result: x
}
```

That branch fixed two of them: `handleTypedAssign_ActorFnCall` inlines only a body of binds and its
reply, and `handleTypedAssign_FunctionCallExpr` generates a destructure and throws on any
statement it can't. Still silent: `genRecursiveFnDef` (src/codegen/rust/expressions.js: only
`Assign`/`TypedAssign`), the lambda inliner around expressions.js:1582, and
`genExprResolvingFunctions`'s callers. Each should generate the statement or throw, never skip it
(memory/compiler.md: no silent acceptance).

## Blocked

Readying waits on the user (2026-12-08): `review.mjs` brings `main` up to `origin/main`, and the
main checkout's uncommitted edit to `notes/tuple-is-a-form-2026-12-07.md` overlaps what
`origin/main` changed there (ec083d8a), so `main` can't catch up. Commit, merge or discard that
edit.

Done, on `t/rust-inliners-drop-statements-they-don-t-generate`: committed, full suite green
(19566, opre 87). Next: `node kanban/review.mjs rust-inliners-drop-statements-they-don-t-generate
--test "npm run test"`.
