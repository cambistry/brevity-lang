---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/split-pre-codegen-tests-into-front-test-files
---
# Split pre-codegen tests into `.front.test.js` files

notes/front-end-tests-2026-12-22.md (decisions 1, 2, 5; its open "how the present tests move").
Taken with the user, 2026-12-26.

The shared test files (`__tests__/**/*.test.js`, run on js, erlang, rust and browser) mix front-end
tests with codegen tests. A compile error, a parse or a typing-pass check runs four times, once
through a Rust build. Every pre-codegen test moves to a `.front.test.js` file next to the file it
came from (`keywords/self_as.test.js` → `keywords/self_as.front.test.js`). It runs once, in the
`front` project. What stays in the original file is codegen: it generates or runs code, on every
target, as now.

## Pre-codegen

Compile errors (`expect(() => compileSource(...)).toThrow(...)`), parse and AST checks, and typing
and type checks that run no code. Generated-code checks (`compile/output.test.js`,
`compile/generated_names.test.js`) are codegen and stay.

Stay per-target:
- a refusal that depends on the target, e.g. a lacking target's test that a capability's forms
  are compile errors there (`lacks` in its `jest.json`);
- `.dom.test.js` files, validation included (`html/di_validation.dom.test.js`).

## Work

- `jest.config.js`: `front` also matches `**/__tests__/**/*.front.test.js`, and the target and dom
  projects ignore that suffix. `__tests__/front/` is unchanged and stays where it is (moving it
  beside its siblings is later refactoring).
- **Move with as little change as possible,** so a moved test can't turn into a false positive:
  the same sources, the same assertions, the same helpers. A test that only needs a target to
  compile gets the front end's compile without a target and nothing else (no rewrite into the
  `compileTree`/`printContract` contract style).
- **Mixed steps split.** An `it` or describe that expects a compile error and then runs a corrected
  form goes in two: the error to the front file, the run kept in place. Keep one together only for
  a highly compelling reason to show them side by side, and say why in the ticket.
- A file that ends up entirely front-end is renamed to `.front.test.js`, leaving no empty sibling
  (e.g. `types/typing_pass.test.js` if that holds).
- Every moved test still runs and passes in `front`. Check that test counts add up per file
  (before = front + codegen kept) and that nothing is lost.
- notes/: a dated note that the split lives in `.front.test.js` files beside their sources,
  superseding decision 2's "its tests in `__tests__/front/`" for new and moved tests.

## Out of scope

- `__tests__/wire/` (its own project).
- The reply-shape matrix files (`reply_shapes.js`, its matrix tests), which
  `retire-the-reply-shape-matrix-for-targeted-tests` replaces.
- Moving `__tests__/front/`.

## Done

- `jest.config.js` needed nothing: `front-tests-are-named-front-test-js` (landed 2cae53744) made
  `front` match `**/__tests__/**/*.front.test.js` and the target and dom projects ignore it.
- 48 shared files split: each one's pre-codegen tests (compile errors; parse, AST, interface and
  typing checks that generate nothing) moved to a `.front.test.js` beside it, by a codemod over
  the AST. An `it` moved with its describe nesting, its leading comments, and the declarations
  and hooks it reads (copied where a kept test reads them too). The original lost what only the
  moved tests read. Sources and assertions are unchanged. Seven files moved whole
  (`services/interface`, `types/typing_pass`, `types/wire_type_encoding`, …).
- The compile, the one change: `compileSource` and `index.js`'s `compile` in a front file are
  `__tests__/front/helpers.js`'s: every pass before codegen run, warnings collected, no target.
- Kept with the targets: five refusals a codegen throws, not the front end (`actor_value` and
  `self_class`: a declared actor as a value needs a `fileName`; `params` and `delimited_form`:
  a default cycle; `ref`: a put to a non-ref; `set`: a set of a non-ref scalar). A `beforeAll` that
  builds (`services/dependency_injection`). Tests of a runtime's library or a codegen module
  (`runtime/equality`, `cam/wire_tokens`), the tooling's (`codegen/decides_nothing`) and the
  infrastructure's (`infra/`), as no compile. The matrix (`types/reply_shape_runs`,
  `typing_pass_matrix`), out of scope.
- Mixed steps split, each half naming where the other is: `services/extract` ("reads past
  multi-line dependency entries": the refusal moved, the call that compiles kept) and
  `services/interface_notation` ("a write-only cell can be set" kept; "can't be subscribed to"
  moved). By hand: `syntax/tokens_accounted` (its parser checks moved, the `end Name` compile
  kept), `syntax/use_expr`'s `it.each` refusals, and `xml/text_interpolation`'s invalid escape
  (moved under the front file's escape describe).
- The headers of seven kept files restored after the cut (a file's top comment went with its
  first section).
- Lint: no new problem; the 12 errors on `main` (escapes in `actor_entries`, trailing commas in
  `interface_notation`) moved as they were.
- notes/front-tests-beside-their-sources-2026-12-26.md: the split, superseding 12-22's decision
  2 for new and moved tests and settling its open "how the present tests move".

### Probed

No language shape changes: test files move. Each touched file's tests counted with jest on
`main` (2cae53744, js) against the branch's kept (js) and moved (front), by title as well as by
number. Every one passes. 1221 on `main` = 648 kept + 575 moved, less the two split tests
(+1 each). The title of only those three changed (the two splits, and the invalid escape,
under a new describe).

| File | `main` | kept | moved |
|---|---|---|---|
| `classes/class_singleton.test.js` | 29 | 25 | 4 |
| `classes/delimited_form.test.js` | 29 | 27 | 2 |
| `classes/extension_doc.test.js` | 7 | 2 | 5 |
| `classes/flattened.test.js` | 13 | 1 | 12 |
| `classes/public_class.test.js` | 46 | 45 | 1 |
| `classes/singleton.test.js` | 19 | 15 | 4 |
| `compile/output.test.js` | 8 | 3 | 5 |
| `core_types/list_validation.test.js` | 39 | 14 | 25 |
| `destructure/lone_names.test.js` | 7 | 2 | 5 |
| `destructure/params.test.js` | 20 | 16 | 4 |
| `functions/arrow_block_lambda.test.js` | 10 | 3 | 7 |
| `functions/bang.test.js` | 139 | 137 | 2 |
| `functions/body_arrow.test.js` | 9 | 5 | 4 |
| `functions/return.test.js` | 24 | 15 | 9 |
| `functions/return_shapes.test.js` | 61 | 53 | 8 |
| `runtime/bang_validation.test.js` | 26 | 12 | 14 |
| `services/actor_interface.test.js` | 51 | 6 | 45 |
| `services/dependency_injection.test.js` | 22 | 12 | 10 |
| `services/extract.test.js` | 26 | 5 | 22 |
| `services/header_bindings.test.js` | 16 | 4 | 12 |
| `services/interface.test.js` | 68 | 0 | 68 |
| `services/interface_notation.test.js` | 51 | 8 | 44 |
| `services/remote_json_document.test.js` | 9 | 5 | 4 |
| `services/service_document.test.js` | 6 | 0 | 6 |
| `services/subclass_interface.test.js` | 31 | 4 | 27 |
| `syntax/comments.test.js` | 37 | 7 | 30 |
| `syntax/file_class_grammar.test.js` | 12 | 11 | 1 |
| `syntax/file_singleton_header.test.js` | 31 | 14 | 17 |
| `syntax/tokens_accounted.test.js` | 5 | 1 | 4 |
| `syntax/use.test.js` | 38 | 8 | 30 |
| `syntax/use_expr.test.js` | 24 | 6 | 18 |
| `syntax/use_factory.test.js` | 9 | 5 | 4 |
| `syntax/use_inner.test.js` | 13 | 9 | 4 |
| `types/interface_nested_fn_param.test.js` | 3 | 0 | 3 |
| `types/reference_fields.test.js` | 12 | 11 | 1 |
| `types/type_coercion.test.js` | 56 | 55 | 1 |
| `types/type_construction.test.js` | 23 | 12 | 11 |
| `types/type_cross_module.test.js` | 6 | 0 | 6 |
| `types/type_dependency.test.js` | 10 | 7 | 3 |
| `types/type_imports.test.js` | 15 | 6 | 9 |
| `types/type_in_actor.test.js` | 17 | 16 | 1 |
| `types/type_interface.test.js` | 8 | 0 | 8 |
| `types/type_named_construction.test.js` | 22 | 20 | 2 |
| `types/type_optionality.test.js` | 15 | 9 | 6 |
| `types/type_union.test.js` | 30 | 29 | 1 |
| `types/typing_pass.test.js` | 13 | 0 | 13 |
| `types/wire_type_encoding.test.js` | 23 | 0 | 23 |
| `xml/text_interpolation.test.js` | 33 | 3 | 30 |

## Accepted (2026-12-26)

Accepted with follow-up `the-refusals-a-codegen-throws-are-lowered-into-the-front-end` (top of To Do). Before landing, on the branch:

1. `__tests__/front/helpers.js`: drop the unused `compileSource`, and its comment with it; the comment kept on
   `compile` loses its backslashes before backticks.
2. notes/front-tests-beside-their-sources-2026-12-26.md, decision 2: a refusal a codegen throws stays with the
   targets until lowered (`the-refusals-a-codegen-throws-are-lowered-into-the-front-end`).

Landing's test, the user's word: a js-only smoke test, `--test "npm run -s test:js"`.
