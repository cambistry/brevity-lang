# A lambda writing its body's cell writes — 2026-12-29

Decided with the user, 2026-12-21 (ticket `a-read-only-param-takes-a-lambda-that-writes-its-body-s-cell`,
merged into `a-write-through-a-lambda-or-a-class-body-isn-t-counted`). Builds on the 2026-12-19
decision in src/effects.js that an anonymous function's tag says whether it writes, by its body,
whatever its arrow.

## Decision

- **A function writing any cell not its own writes,** its enclosing body's cell included. A lambda
  that sets a cell of the body it's written in is a writing function: a read-only (`->`) slot, a
  param or a typed bind, refuses it as it refuses `&g!`:

  ```brevity
  look = (f () -> (Integer)) : Integer -> { return f() }
  @w = {
    m *Integer = 0
    k = look(() -> {            \ 'look' takes a read-only function here, but this one writes (m <- …)
      m <- 1
      return 1
    })
    return m + k
  }
  ```

- **The body's own writes to its own cell don't make the body a writer.** `@w` above writes only
  `m`, its own; the lambda's write is the lambda's, and is why the lambda writes. A cell the lambda
  declares is its own: a write to it makes nothing a writer.

## Also

- **A class's constructing is checked before any function constructing it.** A class body calling
  a writer outside it (`p, q = step!()`) writes while constructing, so it is named `Box!`; a
  function that constructs it unnamed would otherwise be refused for a `!` it rests on (`'@go!'
  never writes`), naming the wrong fault.
