---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-class-reading-an-instance-s-cell-is-unsupported
---
# Erlang: a class's function reading an instance's cell is unsupported

Found by `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target`, which it blocks. On
`main`, erlang:

```brevity
Box = *(n Integer, @label: Text) -> {
  @count *Integer = 0
}
K = *{
  b = Box(1, label: "y")
  @f = { return b.count }       \ a cell of the instance
  @g = { return b.label }       \ its published constructor param
}
```

"Unsupported DotAccessExpr on Identifier in erlang target", every reply form (bare, named, the
whole value, bound, typed). js and rust compile; at file level erlang compiles it too
(`instance_replies.test.js`). Expected: each replies as at file level (`0`, `"y"`).

Tests: runtime, every target, in a class's function.

## Done

- Erlang: a read of a member of an instance a name holds, the name typed as the instance (a
  class's bind of one), is a message to it as a call with no args is, its reply packed as the
  call's (src/codegen/erlang/expressions.js). It threw "Unsupported DotAccessExpr".
- Erlang: a bind of a call on such an instance (`v = kb.get()`, `r = kb.n` as `as_check` lowers a
  reply) took the packed reply whole as its value, on `main` too; it takes its one value, a Tuple
  bind keeping it whole (`oneOfInstance`, src/codegen/erlang/statements.js).
- Tests in `classes/instance_replies.test.js`, every target: in a class's function, its instance's
  cell replied bare, named, as the whole value and bound typed; its published param; a call bound.

## From review (2026-12-09)

Accepted. Left, on `main` too: `erlang-an-instance-s-member-read-through-a-constructor-param-or-in-a-lambda-replies-null` (To Do).
