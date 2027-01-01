---
created: 2026-12-29
children: a-grouped-value-replied-with-an-operator-after-it-doesn-t-parse, a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors
commit: https://github.com/cambistry/brevity-lang/commit/97d2f6a86c9af05378cf7493e7d17b80e4e4f0f2
---
# Parse errors and diagnostics should say what is wrong

Today: a grouped value with an operator after it doesn't parse, a bare method on a Text local and `>>` give internal errors, a signature mismatch names the wrong line, and errors for a dependency point to the header.

Expect: each form parses, or fails with an error naming the form, its line and `use` where a dependency is meant.

## Order

- `a-grouped-value-replied-with-an-operator-after-it-doesn-t-parse`
- `a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors`

`a-function-signature-mismatch-names-the-line-after-its-binding` and `compile-errors-still-send-dependencies-to-the-header` merged into `a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors` (2026-12-29).
