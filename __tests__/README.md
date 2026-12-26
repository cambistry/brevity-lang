# Test-Backed Language Notes

LLM orientation: this directory contains executable behavior tests plus compact markdown notes for agents writing or explaining Brevity. Prefer these notes when generating current examples.

## Current Maps

- Fast generation path: [Writing Brevity Quickly](../docs/LLM_WRITING_BREVITY.md) and [Syntax Crib](../docs/SYNTAX_CRIB.md).
- [Wire / Interop](cam/index.md)
- [Classes](classes/index.md)
- [Destructuring](destructure/index.md)
- [Functions](functions/index.md)
- [Keywords](keywords/index.md)
- [Operators](operators/index.md)
- [Services / Host API](services/index.md)
- [Types](types/index.md)
- [Core Types](core_types/index.md)
- [Browser Target](browser/index.md)
- [Wire Test Messages](cam_test/index.md)
- [Compile API Smoke Tests](compile/index.md)
- [HTML / XML Surface](html/index.md)
- [Exceptions and Errors](exceptions/index.md)
- [Library](library/index.md)
- [Literal Type Inference](literals/index.md)
- [Marshal / Lifecycle](marshal/index.md)
- [Run Smoke Tests](run/index.md)
- [Runtime](runtime/index.md)
- [Self and `class`](self/index.md)
- [Syntax](syntax/index.md)
- [Values](values/index.md)
- [XML Surface](xml/index.md)
- `front/`: front-end tests, mirroring the directories above. Each compiles a source to the checked tree and stops, with no target ([notes/front-end-tests-2026-12-22.md](../notes/front-end-tests-2026-12-22.md)).

## LLM Rules

- Treat tests as stronger evidence than notes.
- Use current syntax from tests: `*Type` cells, `*Name(...)` actor construction, `#name`, `$new`, `term Point`, `use` dependency declarations.
- When unsure, use the simplest current pattern from the relevant directory.
- When unsure, cite the relevant `.test.js` file and keep claims narrow.

## Task Routing

- Writing actor files: [Wire / Interop](cam/index.md), [Functions](functions/index.md), [Values](values/index.md).
- Mutable state: [Operators](operators/index.md), [Ref Cells](operators/ref.md).
- Dependencies and remotes: [Services](services/index.md), [Remote Actors](cam/remote_instance.md).
- Types and typed values: [Types](types/index.md), [Core Types](core_types/index.md).
- Text, list, and blob operations: [Core Type Methods](core_types/methods.md).
- Browser or markup output: [Browser Target](browser/index.md), [HTML / XML Surface](html/index.md), [XML Surface](xml/index.md).
- Runtime messages and lifecycle: [Wire Test Messages](cam_test/index.md), [Marshal / Lifecycle](marshal/index.md).
