---
created: 2026-12-28
---
# A literal Clock interval not above 0 should be a compile error

From `the-page-s-storage-and-clock-a-note-a-blocked-store-a-non-positive-interval`.

Today: by that ticket, a `Clock.every(seconds: 0)` (or negative) is refused when it runs: an `ex`,
`{ $sub.: 'seconds not positive' }`, no timer begun
(notes/storage-and-clock-are-page-services-2026-12-28.md, Open).

Expect: where the arg is a literal, the front end refuses it where the call is written. Decided once
in the front end (notes/codegen-decides-nothing-2026-12-22.md), from the service's document
(src/codegen/browser/dom_documents.js `clockDocument`), not in a codegen.

Done when: `sub... Clock.every(seconds: 0) …` and `seconds: -1` fail to compile, a `front` test
of each; a computed `seconds` still compiles and is refused when it runs.
