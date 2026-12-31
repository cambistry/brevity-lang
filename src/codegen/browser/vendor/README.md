# Vendored for the page's `Markdown` service

Copied whole, unchanged but for marked's source-map comment, so the browser runtime loads them as
it loads the compiler, by relative import, with no bundler and nothing fetched from elsewhere.

- `marked.esm.js`: marked 18.4.5 (MIT), https://github.com/markedjs/marked, from
  `https://cdn.jsdelivr.net/npm/marked@18.4.5/lib/marked.esm.js`.
- `purify.es.mjs`: DOMPurify 3.5.3 (Apache-2.0 or MPL-2.0), https://github.com/cure53/DOMPurify,
  from `https://cdn.jsdelivr.net/npm/dompurify@3.5.3/dist/purify.es.mjs`.

To update one, fetch its new version from the same path and change its line here.
