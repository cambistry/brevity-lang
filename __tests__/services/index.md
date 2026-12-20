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
- [`dependency_injection.test.js`](dependency_injection.test.js): file-level dependency declarations and outgoing Plover messages.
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
