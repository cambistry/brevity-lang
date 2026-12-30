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

## A class's header (the user, 2026-12-19)

- **The same holds for a class's header**, by the same reason: `Box = *(p: P) --> … end Box` with `P`
  declared inside `Box` is an error. A type declared at file level, outside the class, may type the
  class's header.

## A header's names are the scope outside its body (the user, 2026-12-19)

- **At any depth.** A type declared anywhere in the body a header heads isn't there for the
  header: `*(p: *Box::P) -->` with `Box` declaring `P` in the file, and
  `Box = *(p: *Inner::P) -->` with `Inner` declaring `P` inside `Box`, are errors.
- **A class declared in the body isn't a type the header can name.** `*(b: Box) -->` with
  `Box = *() --> … end Box` in the file is an error, and so is a class header naming a class declared
  inside it. A class's header may name the class itself (`Box = *(b: Box?) -->`) and a class beside
  it.
- **A term is never declared again inside its scope** (for now). A class's `term P` with a file
  `term P` around it is an error at its line, as a second file-level `term P` is; so the header's `P`
  in `term P(Integer)`, `Box = *(p: *P) --> … end Box` is always the file's. Sibling classes may each
  declare a `P` (`A::P`, `B::P`).
- **A function is never rebound or shadowed either.** A `use`'s name isn't bound again by a class or
  an actor, private or public (`use Box = "./box"` beside `Box = *() --> … end Box`, or
  `use Svc = "./svc" as { … }` beside `@Svc = actor { … }`), as it isn't by any binding.
