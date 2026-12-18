# File-Level Dependency Injection

LLM orientation: use this as the current source of truth for file-level dependencies. A dependency's types come from its service document; inline `as { … }` claims are for tests.

## Canonical Form

```brevity
use DB = "/services/db"

@query = (
  key: Text
) -->
  :value Text = DB.lookup(:key)
  return :value
end @query
```

Meaning:

- `"/services/db"` is the dependency path.
- `DB` is the local alias used in source.
- `/services/db`'s service document, supplied by the host, is the interface: here, `lookup (key: Text) -> (value: Text)`.
- `DB.lookup(:key)` sends a Plover message to `"/services/db"` with op `lookup`.

## Tested Behavior

- Single and multiple dependency entries compile.
- Bare dependency declarations parse, but `compile()` rejects them unless the host supplies an interface through `options.remotes`.
- Silent calls send outgoing messages and do not wait for a value.
- Replying calls store a continuation and resume when the remote reply arrives.
- Calls are checked against the document: an undefined method or a wrong arg type is a compile error.
- For tests, an inline claim (`as { method (...) -> (...) }`) stands in for the document, and is checked the same way.

## Supplying the Document

A bare `use Remote` parses too. Either way, compilation needs the interface:

```js
compile(ast, {
  remotes: [{ path: 'Remote', service: remoteInterface }]
})
```

`extract(source).interface.service` renders a file's document.

## LLM Rules

- Declare dependencies with `use` (`use Remote = "Remote"`). Keep `as { … }` claims to tests.
- Use `(name: Type)` in service signatures for named args.
- Silent service methods are named with a glued `.` and typed `=> .` (`ping. () => .`); call them with `...`.
- Do not claim dependency discovery is automatic inside this repository; the host must provide unresolved remote interfaces.
