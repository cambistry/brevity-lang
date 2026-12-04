---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/f59c763026b11cfb1483613782045f5f9f90e08b
---
# A loop is written in an `if`'s block

Found building `the-board-s-terminal-views-and-keys`. A `repeat while` in the block of an `if`
is refused in codegen: "An if block can't hold a WhileStatement statement"
(`src/codegen/javascript/statements.js`, `genIfBlockStatements`).

```brevity
@go = (n Integer) {
  k *Integer = 0
  if n > 0 {
    repeat while k < n { k <- k + 1 }
  }
  r Integer = k
  return r
}
```

A refusal that is a gap: nothing about an `if`'s block forbids a loop. Want: a loop there runs,
on js, erlang and rust, with a test; and any statement an `if`'s block still can't hold refused
in validation, naming the form, not in one target's codegen. `kanban/bv/view.bv`'s `rowAtLine`
is a function of its own for this.
