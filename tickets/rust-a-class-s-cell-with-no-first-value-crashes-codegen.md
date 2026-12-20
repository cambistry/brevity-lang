---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-class-s-cell-with-no-first-value-crashes-codegen
---
# Rust: a class's cell with no first value crashes codegen

Follow-up of `a-cell-with-no-first-value-after-another-line-isn-t-declared` (accepted
2026-12-19), which declares `n *Integer` wherever it stands, in a file's body and (its claim) a
class's. The class case has no test, and on rust it crashes codegen, on `main` too, even as the
class's first line:

```brevity
Bx = *() -> {
  n *Integer
  @set! = (k Integer) -> { n <- k }
  @get = { return n }
}
b = Bx()
@go! = {
  b.set!(4)
  return b.get()
}
```

Rust: "Cannot read properties of null (reading '_precomputed')". js and erlang compile.

## Want

- `go!` replies `4` on every target, with a runtime test; also with `@a` before the cell in the
  class.

## Done

- src/codegen/rust/handlers.js: a class's init (`genRustChildInit`) skips a cell declared with no
  value, as the file's init does.
- `__tests__/classes/cell_with_no_first_value.test.js`: the cell first in the class, and after
  another line; set and read. Green on js, erlang, rust and browser.

### Probed

Compiled on `main` (c9632018f) and the branch; run on the branch (js, erlang, rust).

| shape | `main` js / erlang | `main` rust | branch, every target |
|---|---|---|---|
| the cell first in a class | ok | codegen crash (`_precomputed`) | 4 |
| after another line | ok | compiles | 5 |
| a constructor with a param, set from it | ok | codegen crash | 4 |
| a singleton (`S = *{ … }`), `*Text` after another line | ok | codegen crash | `"x"` |
| two such cells around a valued one | ok | compiles | 11 |
| read before any set | js no `re`, erlang `re: null` | `re: null` | the same as `main`: filed `fix-a-cell-read-before-its-first-set-replies-differently-per-target` (at file level too) |

Not probed: a cell of a term or List type with no first value.

