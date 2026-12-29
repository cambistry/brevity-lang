---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-header-param-typed-by-a-type-its-own-body-declares-compiles
---
# Fix: A header param typed by a type its own body declares compiles

Found reviewing `a-spread-destructure-of-a-cell-binds-no-names` (2026-12-18). On `main` (2bfac507).

Problem: this compiles, and runs on every target:

```brevity
*(
  coords: *Point
) -->
term Point(Integer, Integer)
@shift. = (dx Integer, dy Integer) -> {
  coords <- Point(dx, dy)
}
```

Expect: it's refused at compile time. A header is its body's constructor: a type declared in that
body can't type its params (notes/a-header-s-types-come-from-outside-its-body-2026-12-18.md). The
type comes from outside, `use Point = "./point"`.

## Expect

- A compile error where a header's param (a file's `*(…)`, a class's) is typed by a type its own
  body declares, naming the type.
- `__tests__/classes/param_capabilities.test.js` ("file-level *Point write-cap") is written with
  `Point` from a `use`.
- Any other test or doc using the form is rewritten the same way.

## Decision (the user, 2026-12-19)

- **A class's header takes the same rule as a file's:** `Box = *(p: P) --> … end Box` is refused when
  `P` is declared inside `Box`; a type declared at file level, outside the class, may type it. The
  note's Open item is settled so.
- The rewrite of `__tests__/classes/param_capabilities.test.js` landed with
  `a-spread-destructure-of-a-cell-binds-no-names` (`use Geo = "./geo"`, `Geo::Point`).

Next: a check in src/validate.js that a header's param (a file's `initParams` past its
dependencies, a class's) has no type in it that the body it heads declares, naming the type;
tests for both.

## Done

`checkHeaderTypes` (src/validate.js): for each actor, the types its body declares (a file's, with
no owner; a class's, its owner path ending in the class), and each header param's type's addresses
(`addressesIn`, so `List[Point]` too): one naming such a type is refused, "'coords' is typed
'Point', which the body its header heads declares: a header's types come from outside the body it
heads". A dependency's param (a `use`'s, `./geo:Point`) names no own type. The rewrite of
`param_capabilities.test.js`'s `*Point` case landed with `a-spread-destructure-of-a-cell-binds-no-names`.

Tests: `__tests__/classes/param_capabilities.test.js`, "a header's types come from outside its body
— compile errors": a file's header, one inside a List, a class's header; a class's header typed by a
file-level type compiling.

### Probed

js compile, `main` (bc61bdc3) beside the branch; validation is shared.

| Shape | `main` | branch |
|---|---|---|
| the ticket's: `*(coords: *Point)`, `term Point` in the file | compiles | refused |
| `*(ps: *List[Point])` | compiles | refused |
| `Box = *(p: *P) --> term P … end Box` | compiles | refused |
| `term Q` at file level, `Box = *(q: *Q)` | compiles | compiles |
| `*(coords: *Geo::Point)`, `use Geo = "./geo"` (the landed test) | compiles | compiles; runs |
| the rest of the suite | | full js green |

## Sent back from review (2026-12-19)

`checkHeaderTypes` (src/validate.js) refuses a header param, a file's or a class's, typed by one of
its body's own types, in a union, bare, or in a function's profile. `use Geo = "./geo"` with
`*(coords: *Geo::Point) -->` still compiles, rightly. **A type declared deeper in the body
escapes:**

```brevity
*(p: *Box::P) -->
Box = *() -->
  term P(Integer)
end Box
```

```brevity
Box = *(p: *Inner::P) -->
  Inner = *() -->
    term P(Integer)
  end Inner
end Box
```

Both compile on `main` and the branch, and should be refused.

Still open with the user (to be added here when decided): which `P` a class header's name means
when the file and the class both declare one, and whether a class declared in the body counts as
one of its types (`*(b: Box) -->` with `Box` in the same file).

### Before readying again

1. A header param typed by any type declared inside the body it heads, at any depth, refused;
   a compile-error test for each shape above.
2. The two open questions as the user decides them.

### Decided (the user, 2026-12-19), for the send-back above

1. **A header's names are the scope outside its body.** In
   ```brevity
   term P(Integer)
   Box = *(p: *P) -->
     term P(Text)
   end Box
   ```
   the header's `P` is the file's `P(Integer)`. **A term is never redefined or shadowed** (for
   now): Box's `term P(Text)` is a compile error, at its line, as a second file-level `term P` is.
2. **A class declared in the body isn't a type the header can name.** In `*(b: Box) -->` with
   `Box = *() --> … end Box` below it, `Box` is an unknown type at the header: a compile error.
   A function is never rebound or shadowed either, so `use Box = "./box"` beside
   `Box = *() --> … end Box` is a compile error.

### Also before readying again

3. A header's type names resolved outside its body; the program in 1, without Box's own `term P`,
   compiles and types `p` by the file's `P`.
4. A term declared again in a nested scope refused, with a compile-error test.
5. `*(b: Box)` with `Box` declared in the body refused as an unknown type; `use Box` beside a
   `Box = …` binding refused; a compile-error test each.
6. The decisions in `notes/a-header-s-types-come-from-outside-its-body-2026-12-18.md` (its Open
   item settled), or a new dated note.

### Note from review of `a-use-name-is-the-file-s-own-in-an-address` (2026-12-19)

Step 5's refusal covers a public actor too: `use Svc = "./svc" as { … }` beside `@Svc = actor { … }`
compiles today, and should be refused (`Svc = actor { … }` is refused). With that ticket, a request
to `:Svc` is answered by the inner actor on js and relayed out to `./svc` on erlang. Refused, the
two can't disagree.

## Rechecked (2026-12-29, `main` 22b94877c)

`main` still compiles every shape here: the body's own type (a file's, a class's, one deeper, a class
declared in the body), a term declared again inside a class, and `use Box` beside `Box = …` or
`@Box = …`. The decisions of 2026-12-19 stand, and steps 1 and 3 to 6 are the work.

The branch is from 2026-12-19, before the tree restructure (170 commits behind). Kept to draw on: take
what holds, its tests first, onto the front end as it stands. Kept out of group 1's merged tickets: it is a ticket's work by
itself.
