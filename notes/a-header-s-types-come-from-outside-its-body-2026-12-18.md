# A header's types come from outside the body it heads (2026-12-18)

Supersedes the line in `file-singleton-header-2026-11-13.md` (Rules, "Head of the file only") that
a type which sat above a `*` header goes below it.

## Decision (the user)

- **A header's param can't be typed by a type declared in the body it heads.** A header is its
  body's constructor, a function; a type defined inside a function isn't there for the function's
  own params. The type comes from outside: a `use`, for a file's header.

```brevity
use Point = "./point"
*(coords: *Point) -->
```

Never:

```brevity
*(
  coords: *Point
) -->
term Point(Integer, Integer)       \ error: Point is declared in the body this header heads
```

## Reasons

- The caller constructs the file. It can only pass a value of a type it can name, and a type the
  file declares inside itself isn't there until the file has been made.

## Open

- The same holds for a class's header (`Box = *(p: P) --> … end Box` with `P` declared inside
  `Box`), by the same reason. A type declared at file level, outside the class, may type the
  class's header.
