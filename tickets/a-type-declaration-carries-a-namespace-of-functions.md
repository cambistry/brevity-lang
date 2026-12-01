---
created: 2026-11-25
---
# A type declaration should carry a namespace of functions / auto bang fns

Design: `notes/type-namespaces-2026-11-25.md`.

```brevity
type Ticket(slug: Text, title: Text, status: Text, created: Text) {
  label = (t Ticket) -> "#{t.title}  (#{t.slug})"
  newer = (a Ticket, b Ticket) -> a.created > b.created
}

Ticket.label(t)
:label = Ticket
```

Want:

- The block holds functions only, none that write: a cell, a `!` function or a `.` function in it is a compile error.
- Entries are reached through the type (`Ticket.label(t)`, `t |> Ticket.label`, `:label = Ticket`), never through a value: `t.label` stays a field read, and is an error when there is no such field.
- No `@` and no `self`: the namespace is an Object of functions, not an actor. Siblings see each other by lexical scope.

Open (in the note): an entry sharing a field's name, adding functions to an imported type, and generic types.

Also: should auto-bang functions for cell actors be built into the language when a function returns a value of the Type?

```brevity
type Item(count: Integer) {
  bump = { Item(count: count + 1) } 
}

i *Item = Item(count: 0)
i.bump!
i.count == 1

## Decisions (2026-11-27)

1. **Explicit params, no `self`.** A namespace function takes the value as a param:
   `bump = (i Item) -> Item(count: i.count + 1)`. On a cell of the type, `i.bump!` is
   `i <- Item.bump(i)`: sugar, automatic for every entry whose first param is the type and which
   returns the type. Nothing is declared to get it.
2. **A dot read on a cell works:** `i.label` is `Item.label(i)`. It doesn't change the cell.
3. **An entry sharing a field's name is a compile error.**
4. **A type from another file:** its functions run there. A call is a message to the declaring
   file; the code doesn't exist in the importing one. Adding functions to an imported type stays
   out.
5. **No purity check in this pass:** the supporting mechanisms don't exist. Follow-up:
   `check-that-a-type-namespace-function-is-pure`. The rule against cells, `!` and `.`
   functions in the block stands (they're forms the block can't hold).
6. **Generic types are out:** a parameterised type with a block is a compile error for now.
7. **`:label, :newer = Ticket`** is built if `:before = Text` works today.

8. **On a plain value (not a cell), neither works:** `t.label` and `t.bump!` are errors, as for
   the built-in types. `Item.label(t)` is the form.

**Done (2026-11-27), for a type declared in the same file:** the block parses as a body of
functions (src/parser.js parseTypeDecl), each a function of the declaring actor, `Item__label`
(src/type_namespaces.js hoistTypeNamespaces); calls through the type, `|>`, `:x = T`, and the
cell sugar are lowered after type constructions are known (lowerTypeNamespaces). A type from
another file: `a-type-namespace-from-another-file`.

Fixed on the way, on every target: a typed bind of an own function's call reads its reply
into the type (src/as_check.js); typed params of every named function are read into their type
on arrival; a replied call's value goes on as its callee sent it (js); a field read of a typed
value carries the field's type (src/call_types.js markFieldTypes). Tests in
__tests__/types/type_namespaces.test.js.
