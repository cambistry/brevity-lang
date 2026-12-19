---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-positional-destructure-of-an-instance-s-mixed-reply
---
# A positional-only destructure of an instance's mixed reply

Follow-up of `erlang-and-rust-a-destructure-of-an-instance-s-mixed-reply-miscounts`. On erlang
and rust an instance's reply comes back untagged; a destructure reads its last value as the named
part only when its pattern takes a named item. One taking positionals only reads the named part as
a positional:

```brevity
Box = *(n Integer) -> {
  @mixed = () -> { return n, label: "box" }
}
@sole = {
  b = Box(1)
  (n) = b.mixed()      \ erlang and rust: "takes one positional value, and got 2" (expected)
  return :n
}
```

Want: the split by the reply's static shape (the class's method, `classMethods`), not by the
pattern, on erlang and rust. Tests on every target, beside `slot_types.test.js`.

## From review of `erlang-and-rust-a-destructure-of-an-instance-s-mixed-reply-miscounts` (2026-12-08)

Erlang finds the instance's call by matching the generated code's text
(`/^bv_object_pack\((bv_child_call_\(.*)\)$/`, `genDestructureAssign`,
src/codegen/erlang/statements.js): a change to how that call is emitted turns the fix off
silently. While here, mark the call where it's generated and read the mark.

## Done

On `t/a-positional-destructure-of-an-instance-s-mixed-reply`.

- `(n) = c.mixed()` bound the whole reply, on every target: `soleBind` (src/validate.js) makes
  `(x) = v` the plain bind `x T = v` unless v is a Tuple, and took a tuple's type for a `Tuple`
  only by that name, never by its shape (`["Integer", {"label": "Text"}]`). A shape or named
  entries is a Tuple: it stays a destructure, its one positional value taken, the named ones left
  (notes/a-type-value-destructures-only-by-spread-2026-12-05.md).
- Rust split an instance's untagged reply by the pattern: a positional-only one read the named
  part as a positional (`x, y = c.two()`: "takes 2 positional values, and got 3"). It's split by
  the reply's type (`isMixedReply`, src/type_enc.js; `replyObject`, src/codegen/rust/statements.js),
  the pattern still read where the type says nothing.
- Erlang: an instance's reply comes back tagged (`bv_child_call_`), so the text-matched split
  the review flagged (`/^bv_object_pack\((bv_child_call_…/`) did nothing; it's gone, and every
  case passes without it, a mark not needed.
- Tests, `destructure/slot_types.test.js`: positionals only, of a reply with a named part, in a
  body, at file level, of a function, in a lambda; every target.

### Probed

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `(n) = c.mixed()`, a local instance (ticket) | `[1, {label}]` tagged `Integer`, all three | `1`, `Integer` |
| the same, a file-level instance | the same | `1` |
| `(n) = mixedFn()`, a function | the same | `1` |
| `(n) = c.mixed()` in a lambda | `1` / `1` / arity error | `1` |
| `x, y = c.two()` | `3` / `3` / arity error | `3` |
| `x, y = c.plain()`, no named part | `3`, all | `3` |
| `n, :label = c.mixed()` | `1, "box"`, all | the same |
| `x, ... = c.two()` | `1`, all | `1` |
| `(n Integer) = b.two(v)`, two positionals | compile error, all | the same |

Not probed: a reply that's a union of shapes (`isMixedReply` asks every shape for a named part).

## Accepted (2026-12-18): lands after `a-positional-destructure-of-a-mixed-reply-binds-the-whole-tuple`

The two fix the same bug and conflict in `src/validate.js` (`soleBind`) and
`src/codegen/rust/statements.js` (`replyObject`). This one is the superset: refreshed onto `main`
after that one lands, take this branch's side of both (`isMixedReply`; the shape-or-named-entries
line), and keep both test files.
