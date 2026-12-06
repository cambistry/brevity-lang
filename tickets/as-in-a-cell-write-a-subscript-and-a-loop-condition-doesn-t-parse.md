---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/compare/main...t/as-in-a-cell-write-a-subscript-and-a-loop-condition-doesn-t-parse
---
# Fix: `as` in a cell write, a subscript, and before a loop's `{` doesn't parse

Found in `a-nullable-value-bound-to-a-non-null-type-is-unchecked`, where the board took `as T` on
its list reads and needed parens or reordering at each of these:

```brevity
cell <- List.at(xs, k) as Text        // Expected a line break or ';' after a statement, got KEYWORD 'as'
y = xs[List.at(ks, 0) as Integer]     // Expected RBRACKET
repeat while (List.at(hs, k) as Integer) + 1 <= y {   // Expected ',' between params: `(… as T) {` read as a lambda
```

`as`'s precedence is settled (`as-before-null-coalesce-and-in-parens`): these should parse as
the value they're in, on every target, with tests.
