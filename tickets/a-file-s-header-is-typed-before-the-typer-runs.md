---
created: 2026-12-23
---
# Decide: whether a file's header is typed before the typer runs

Left by `the-front-end-types-once` (2026-12-23).

Today, by that ticket's default: these stay as they are, typed in extract (`runExtractPasses`,
before validate and so before src/typing.js), because the file's interface is written from extract's
result (index.js `extract`). Each types a value by `inferType` (src/type_infer.js: the typer's
rules, `typeByRules`, over a map of names, not the typed tree):

- `typeParamsFromDefaults` (src/param_defaults.js): an untyped param takes its default's type
  (`(a Integer, b = a + 1)`), in extract and again in validate.
- `lowerTypeNamespaces` (src/type_namespaces.js, 4 calls): a type namespace's values, keys and
  receivers.
- The parser's guess at an untyped cell's type (src/parser.js, its local `inferType` where
  `stateVarDecls` are made): a literal's kind, or a call's callee name, else `'Anything'` with
  `typeUnknown`, which typing.js and validate's cell typing then read.

Expect: not decided.

Decide: whether the interface is written after the typer (so a header's types are the typer's,
and these passes move after it and read `ty`), or a header stays typed before the body as its
signature, by the typer's rules applied to the header alone. Then do it, and delete the guesses
the choice makes dead.
