# Services / Host API

LLM orientation: this directory covers host-facing compiler interfaces, not only source-language syntax.

## Public Host API

- `extract(source)`: parse source and return `ast` plus interface metadata.
- `compile(ast, options)`: validate an AST and emit target code.

This split lets a host inspect dependencies, resolve remote service documents, and then compile with the resolved context.

## Tested Areas

- [`extract.test.js`](extract.test.js): AST/interface return shape, params rendering, service rendering, unresolved remotes, extract-to-compile round trips.
- [`interface.test.js`](interface.test.js): public handler signatures, silent functions, overloads, optional args, private helper exclusion.
- [`actor_interface.test.js`](actor_interface.test.js): public class signatures and the actor method surfaces they produce.
- [`subclass_interface.test.js`](subclass_interface.test.js): subclass class surfaces, parent spreads, multi-parent rendering (`C A ^ B ^ (c: Integer) -> *{ … }`).
- [`dependency_injection.test.js`](dependency_injection.test.js): file-level dependency declarations and outgoing Wire messages.
- [`interface_notation.test.js`](interface_notation.test.js): service-document entry forms, invalid forms, props and cells, constructor profiles in source.

## Service Document Notation

One entry per line (or comma-separated). Each entry is a name, a space, and a definition: no entry colon, no `=` on types.

```text
{
  term Point(Integer, y: Integer)       value type declaration
  add (a: Integer, b: Integer) -> (sum: Integer)
  clone () -> (Node)                      overloads: one line each,
  clone (deep: Boolean) -> (Node)         repeating the name
  log! (Text) => .                        silent
  Counter (start: Integer) -> *{          constructor; body always written
    get () -> (value: Integer)
  }
  Text Node ^ *{}                     supertype, no members of its own
  set label (Text)                        write-only cell ($set only)
  count *Integer                          writable cell ($get, $set, $sub)
  seen &Integer                           read-only cell ($get, $sub)
  total Integer                           prop: read as an op, not an address
}
```

A cell is an address: its reads, writes and subscriptions are `$get`, `$set` and `$sub` sent to `… count`. A write sent one-way is `$set.`, with no reply; `$set` replies with the cell's address. A prop is an attribute of its actor, read with `{op: 'total'}`; it can't be set or subscribed to (compile errors). Source reads every member the same way (`Remote.count()`); the compiler picks the wire form from the document. See `notes/at-sigil-internal-and-quoted-names-2026-11-12.md`.

The `->` before a return or `*{` is optional on input and always emitted. Returns are always parenthesized (or `.`). Colons inside parens still mark named params and fields.

The same constructor profile appears in source:

```brevity
use Thing = "./thing" as (a: Integer) -> *{ get () -> (value: Integer) }
Coerced = Other as (a: Integer) -> *{ get () -> (value: Integer) }
```

## Test Files

Also tested here, each file by its first `describe`:

- [`dir.fs.test.js`](dir.fs.test.js): a Dir, through the host
- [`dir_in_a_class.fs.test.js`](dir_in_a_class.fs.test.js): a class reads its actor's Dir
- [`dir_views.fs.test.js`](dir_views.fs.test.js): a chain through a Dir entry's views
- [`file.fs.test.js`](file.fs.test.js): a File, through the host
- [`file_from_a_function.fs.test.js`](file_from_a_function.fs.test.js): an actor a function returns, bound to Text
- [`file_level_sub.fs.test.js`](file_level_sub.fs.test.js): a sub at file level on a File made there
- [`file_read_in_lambda.fs.test.js`](file_read_in_lambda.fs.test.js): a File read as Text in a lambda
- [`file_typed_uses.fs.test.js`](file_typed_uses.fs.test.js): typed uses of a File's read
- [`file_update.fs.test.js`](file_update.fs.test.js): <| on a File of a type
- [`file_views.fs.test.js`](file_views.fs.test.js): a File of a type
- [`header_bindings.test.js`](header_bindings.test.js): use bindings — forms
- [`remote_json_document.test.js`](remote_json_document.test.js): a JSON document in remotes
- [`service_document.test.js`](service_document.test.js): the service document
- [`sub_service_calls.test.js`](sub_service_calls.test.js): a call through a sub-service
- [`waits_inside_waits.test.js`](waits_inside_waits.test.js): a wait inside a wait

## LLM Rules

- Public service documents omit `@` from handler names.
- Entries have no colon: `name (params) -> (returns)`, `Name (params) -> *{ … }`.
- Silent handlers render with their dot: `notify. (Text) => .`.
- Optional args render as `["%opt", T]` in the JSON document, bracketed (`(Text, [Text])`) in the text notation.
- Private `#name` and bare helper functions do not appear in service docs.
- Public classes use `@Name = ...` when they should be exported through the service interface.

## Documents

- [`extract()`](extract.md)
- [File-Level Dependency Injection](dependency_injection.md)
