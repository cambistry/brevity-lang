---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-local-s-type-leaks-into-another-handler-s-local-of-that-name
---
# A local's type leaks into another handler's local of that name

Found folding `__tests__/syntax/use.test.js` (`consolidate-test-fixtures-to-one-or-two-per-file`).
Two handlers in one file, each with a local `c`:

```brevity
use :Counter = "./svc"
use Board = "./board"
use Board::Column
@viaClass = {
  c = Counter()
  y Integer = c.get()
  return y
}
@slug = {
  c Column = Board.first()
  return c.slug
}
```

with `./svc` a document holding a `:Counter` class, and `./board` one whose `first` replies a
`:Column` (`{ slug: Text }`). `@slug`'s reply loses its `ty` on js and erlang (`re: ['inbox']`, no
`ty: ['Text']`), and rust doesn't build: `let …: String = (c__1).get("slug")…` reads a `Value`.
Renamed to `col` in `@slug`, all three are right. So `c`'s type in `@slug` is taken, at least
in part, from `@viaClass`'s `c`.

Fix the general path: find where a local's type is kept by name across function bodies
(type inference, the field-read typing, rust's local types) and scope it to its body. Ask what
else reads that table.

Tests: the case above on js, erlang and rust, in `__tests__/syntax/use.test.js`'s folded
describe ("use — documents and values the host supplies"), with `@slug`'s local named `c`
again.
