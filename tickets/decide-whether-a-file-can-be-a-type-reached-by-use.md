---
created: 2026-12-19
---
# Decide whether a file can be a type reached by `use`

Two reviews (`a-typed-bind-of-a-header-cell-param-sends-as-to-its-value`,
`a-spread-destructure-of-a-cell-binds-no-names`; also written in
`a-header-param-typed-by-a-type-its-own-body-declares-compiles`) asked for tests written as
`use Point = "./point"`, `Point` then used as a type. That isn't a form today: a `use` binds a
dependency (an actor, `notes/file-and-dir-are-host-services-2026-11-29.md`), and a type is reached
through it, as `Geom::Point` (`types/type_imports.test.js`) or by a destructure
(`notes/use-as-binding-2026-11-18.md`). Those tickets used `use Geo = "./geo"` with `Geo::Point`.

Question for the user: is a file that *is* a type a form (a term or class file, `use Point =
"./point"` binding the type), and if so what such a file is: its declaration at file level, its
address, how it's sent and replied. Read with `notes/use-from-2026-12-02.md` (`use … from`, under
investigation), which would change the `=` in any spelling chosen.

Design first: no code until it's decided and written in `notes/`.
