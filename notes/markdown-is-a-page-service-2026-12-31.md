# Markdown is a service of the page — 2026-12-31

Follows `storage-and-clock-are-page-services-2026-12-28.md`: a service by a bare name, reached by a
message, served by the browser's runtime (src/codegen/browser/runtime.js; its document in
dom_documents.js). The wire host doesn't serve it.

## Decision

- **`use Markdown`: `Markdown.html(text)` replies the text's HTML,** GitHub's flavour (headings,
  lists, code, tables, quotes, links), as `Text`.
- **What it replies is safe to set as an element's `inner_html`:** a script, an element's handler
  (`onerror=`) and a `javascript:` link are taken out; other markup in the text is kept, as GitHub
  keeps it. A page shows a text's HTML by `el.inner_html <- Markdown.html(text)`.
- **A converter, not one of our own:** marked (the HTML) and DOMPurify (the cleaning), vendored
  whole in src/codegen/browser/vendor/ (README there: versions, sources), loaded at the first call,
  so a page that doesn't use the service never loads them. A page reaches nothing but its own site.
- A text that isn't one is an `ex`, `{ html: 'no text' }`; a converter that won't load,
  `{ html: 'failed' }`.

## Reasons

- A ticket page's Markdown written in Brevity was some 200 lines of parsing that GitHub's
  rendering still differed from. A service keeps the page about what it shows.
- As a service, not a page's `eval`, it needs no JS grant, and the page reads as Brevity.

## Open

- Options: a text's headings given ids, links to its own repo's paths made absolute.
- A reply as elements the page can reach into (a slug in `code` made a link), not only markup.
  The ticket page (site/board/t.bv) links its slugs by a JS `eval` after setting the HTML, until
  then.
