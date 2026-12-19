---
created: 2026-12-18
---
# A header param typed by a type its own body declares compiles

Found reviewing `a-spread-destructure-of-a-cell-binds-no-names` (2026-12-18). On `main` (2bfac507):

```brevity
*(
  coords: *Point
) -->
term Point(Integer, Integer)
@shift. = (dx Integer, dy Integer) -> {
  coords <- Point(dx, dy)
}
```

compiles and runs on every target. A header is its body's constructor: a type declared in that body
can't type its params (notes/a-header-s-types-come-from-outside-its-body-2026-12-18.md). The type
comes from outside, `use Point = "./point"`.

## Want

- A compile error where a header's param (a file's `*(…)`, a class's) is typed by a type its own
  body declares, naming the type.
- `__tests__/classes/param_capabilities.test.js` ("file-level *Point write-cap") is written with
  `Point` from a `use`.
- Any other test or doc using the form is rewritten the same way.

## Blocked

Waits on `a-spread-destructure-of-a-cell-binds-no-names` landing (Accepted, not yet on `main`): its
branch already rewrites `__tests__/classes/param_capabilities.test.js` ("file-level *Point
write-cap") with `use Geo = "./geo"` and `Geo::Point` (a `remotes` service), the second Want.
On `main` the check would refuse that test as written, and a second rewrite would collide with it.

Also for the user, before it resumes: the note
(notes/a-header-s-types-come-from-outside-its-body-2026-12-18.md) decides a **file's** header and
leaves a **class's** header as Open ("by the same reason"). The Want names both. Leaning: the
file's header only here, the class's as its own decision. Its example `use Point = "./point"` is
the form `decide-whether-a-file-can-be-a-type-reached-by-use` asks about; the rewrite uses
`Geo::Point`, as the parent's does.

Nothing done yet. Next: once the parent lands, branch from `main`; a check in src/validate.js that
a file header's param (the file actor's `initParams`, not a dependency's) has no type in it that is
one the file declares (`:Name`, `ast.types`), naming the type; tests beside the parent's.
