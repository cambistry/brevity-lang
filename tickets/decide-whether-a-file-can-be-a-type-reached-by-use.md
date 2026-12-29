---
created: 2026-12-19
---
# Decide: whether a file can be a type reached by `use`

Two reviews (`a-typed-bind-of-a-header-cell-param-sends-as-to-its-value`,
`a-spread-destructure-of-a-cell-binds-no-names`; also written in
`a-header-param-typed-by-a-type-its-own-body-declares-compiles`) asked for tests written as
`use Point = "./point"`, `Point` then used as a type.

Today: that isn't a form: a `use` binds a dependency (an actor,
`notes/file-and-dir-are-host-services-2026-11-29.md`), and a type is reached through it, as
`Geom::Point` (`types/type_imports.test.js`) or by a destructure
(`notes/use-as-binding-2026-11-18.md`). Those tickets used `use Geo = "./geo"` with `Geo::Point`.

Expect: not decided; the user's proposal is below.

Decide: is a file that *is* a type a form (a term or class file, `use Point =
"./point"` binding the type), and if so what such a file is: its declaration at file level, its
address, how it's sent and replied. Read with `notes/use-from-2026-12-02.md` (`use … from`, under
investigation), which would change the `=` in any spelling chosen.

Design first: no code until it's decided and written in `notes/`.

## Proposal (the user, 2026-12-19)

Proposed, not today's behaviour:

```brevity
use Term = "./term"      \ optional: dependency terms and types its fields use

term (Term, Type) {
  @method = ...
}
```

The file is an actor that resolves to the term, and here hosts its singleton (its body). A file
whose term has no body has no singleton: it is no actor, and exists only as a service doc (the
interface the compiler writes for a file), its type read from there:

```brevity
term (
  name: Text
  id: Integer
)
```

A `term (…)` header
is a file kind beside `*(…)` (a factory) and `actor { … }` (a singleton): the term is unnamed in
its file, and an importer's `use Point = "./point"` binds it.

**How the singleton is reached** (the user, 2026-12-19, with the current messaging talks): by
default a type's singleton is connected by a port, not by global addressing (ports and addresses
as in `notes/messaging-a-host-is-joining-2026-12-18.md`: a port is held, unnamed, its far end
fixed). And only when the remote singleton is called: a `use` of the file, and reading its type,
open no connection; the first call through it does.

Open, to settle with the user:
- **Its tag.** A term's `ty` is its name. Two importers may bind the file under different names, so
  the tag comes from the file (its address, as a private class's is `:~Box`), not the importer's
  name?
- **`@method` on the term.** A function of the type, sent to the file actor (`Point.method(…)`),
  beside the per-value `as` conversions a term's body holds today? What does it take as the value:
  a param, or none?
- **The address of a doc-only file.** No actor answers at `./point`: a `use` of it binds the type
  alone, and a call through it (`Point.method(…)`) is refused at compile time, as an unknown
  member of the doc?
- **The other cases** "in this case" implies: a file whose header is a class, hosting its factory.
