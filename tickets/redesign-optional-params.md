---
created: 2026-11-29
---
# Redesign: optional params

Proposal: there are no optional params in declarations, only default values.

In service docs, a field with a default is marked optional.

In BV types, optional fields or ranges of fields are bracketed fully:

(Integer, [Integer, Integer]) -> ()
(req: Boolean, [opt: Text]) -> ()

If there are both optional positional and optional named fields, these are preferentially grouped separately:

(Text, [Text], x: Integer, [y: Boolean]) -> ()

## Decision (2026-12-04)

- **Declarations and param lists have no optional marker, only defaults.** `type User(id: Text,
  ? nickname: Text)` is written `type User(id: Text, nickname: Text = "")`: a field or param
  with a default may be omitted, and its default is of its type. Function and class params
  already work this way.
- **A nullable type defaults to null unwritten.** `(x: Integer | null, y: Text?)` both default
  to null, so both may be omitted.
- **Types show optional fields bracketed** (function types, interface text, shown types,
  diagnostics): `(Integer, [Integer, Integer]) -> ()`, `(req: Boolean, [opt: Text]) -> ()`.
  No brackets in declarations.
  - A positional group is filled from the left: its first without its second, never the
    second alone. A named group's fields are each optional on their own. No nesting.
  - **One canonical shape:** required positionals, one optional positional group, required
    named, one optional named group: `(Text, [Text], x: Integer, [y: Boolean]) -> ()`. A
    group mixing positional and named, or a second group of one kind, is an error.
- **The prefix `?` goes entirely** from field and param positions, in source and interface
  text. `T?` (nullable) and the `(expr)?` presence test are other forms and stay.
- **The wire is unchanged:** a service doc marks a defaulted field `optional`; the type
  encoding (`%opt`) stays.
