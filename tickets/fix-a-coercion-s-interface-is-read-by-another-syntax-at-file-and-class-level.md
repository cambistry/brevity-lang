---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level
---
# Fix: a coercion's interface is read by another syntax at file and class level

From `every-name-and-call-has-its-type`'s review (2026-12-29), a follow-up of
`a-reply-held-whole-is-typed-by-what-its-source-says`.

Problem: `x = y as { … }` in a body reads its interface as a service document does (src/parser.js
`coercedToShape`, `parseInlineIface`); at file or class level the same text is a `ServiceCoercion`, read by
`parseServiceConstraint`, where `(Integer)` is a slot named `Integer` with no type, accepted silently.

```brevity
pass = (x Anything) -> x
@Box = (n Integer) -> *{ @get = () -> { return n } }
fl = pass(@Box(11)) as { get () -> (Integer) }
@fileLevel = { return fl.get() }     \ "'fl.get()' gives several values": its reply is a slot named Integer
@body = {
  x = pass(@Box(11)) as { get () -> (Integer) }
  return x.get()                     \ 11, an Integer
}
```

Expect: one reading of a coercion's interface wherever it stands, the document's; a slot with no type
refused where it's written. The class-level coercions in the tests (`classes/wrapped.test.js`,
`front/services/dependency_injection.front.test.js`) read alike.

Tests: a `front` test of the file-level and class-level forms' types, and of the untyped slot refused; a
runtime test of the file-level one, every target.

## Done

On `t/a-send-is-checked-against-its-shape`, commit 3a8ff9ef7.

- `src/parser.js`: a file- or class-level `x = v as { … }` is the body's form, an Assign carrying its
  interface (`coercedToShape`), read as a service document's (`parseInlineIface`, src/parser_interface.js). The
  cell its bind makes carries the interface too. A coercion with a constructor profile (`C = Raw as (…) -> *{
  … }`) stays a `ServiceCoercion`, its interface read the same way. `parseServiceConstraint` is left only for a
  param's written profile (`inner { @double … }`), which is another form.
- The coerced bind is typed by its value, as a body's was on `main` (a coercion is a claim). At class level
  that makes `d = inner as { … }` `Anything`, as `plain = inner` is; it was `Actor`, its cell tagged `"*"`, and
  is now tagged by its value (`front/values/slot_tags`).
- What only the file- and class-level form had, every coerced bind has, a body's included: a call through it
  is checked against its interface, its args' types too (src/validate.js, by the name's binding), and before a
  dependency's document; and a value that can't be an actor is refused (src/as_check.js).
- A coercion's entries are the document's, `name (…) -> (…)`: `@name` is refused there, as it was in a body.
  The tests' class- and file-level coercions (`classes/wrapped`, `services/dependency_injection`, their front
  tests, `slot_tags`, `a_send_needs_a_shape`) are written so. One front test (`as-cast rejects wrong arg type`)
  took `:result` from a call replying `value`, which now errors first; it takes `:value`, and asserts the
  mismatch's message.
- The codegens' plain `ServiceCoercion` paths (js, erlang, rust) are dead and removed.
- Tests: `front/types/coercion_interface` (file, class and body coercions' types; an untyped slot at file and
  class level; an `@` entry), `types/coercion_interface` (the file-level one, every target).

### Probed

| Source | `main` | Branch |
|---|---|---|
| `fl = pass(@Box(11)) as { get () -> (Integer) }`, `return fl.get()` | `'fl.get()' gives several values…` | compiles; runs 11 (+1 = 12, every target) |
| same, `get () -> (count)` | `'fl.get()' gives several values…` | `'count' is not a type` |
| class-level `d = inner as { get (n) -> (Integer) }` | `'d.get()' gives several values…` | `'n' is not a type` |
| body `x = 5 as { get () -> (Integer) }` | compiles | `Cannot render Integer as an actor…` |
| body `x = y as { get (key: Text) -> … }`, `x.get(key: 42)` | compiles | `Type mismatch: cast 'x' constrains 'get' param 'key' to 'Text', but got 'Integer'` |

Front 6001, js 5104 passed; the coercion tests on js, erlang, rust and browser, 412 passed.

Not this ticket's: `value` alone is taken as a type, in a document (`get () -> (value)` compiles, on `main`
too) and a param (`(x value)` gives `No type for this value`, not `'value' is not a type`); any other name is
refused. Filed as `fix-value-is-read-as-a-type`.
