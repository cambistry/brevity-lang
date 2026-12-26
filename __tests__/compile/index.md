# Compile API Smoke Tests

LLM orientation: this directory contains basic host API smoke tests for `extract()` and `compile()`.

## `extract()`

Tested behavior:

- input must be a string
- result has `ast`
- result has `interface`
- interface includes function signatures
- non-empty params render alongside service docs

## `compile()`

Tested behavior:

- `compile(ast, options)` returns emitted source as a string
- the emitted runtime holds only what the program reaches (js and rust: a program with no List has no List functions)
- generated names are numbered per program, so recompiling a file after another gives the same output ([`generated_names.test.js`](generated_names.test.js))

For detailed host API behavior, use [Services / Host API](../services/index.md).

## Test Files

Also tested here, each file by its first `describe`:

- [`output.test.js`](output.test.js): extract
