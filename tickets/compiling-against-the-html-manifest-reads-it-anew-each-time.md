---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/22824e4a14b981f406037a0eb93312e397cdef69
---
# Compiling against the HTML manifest reads it anew each time

The full suite takes 15 to 18 minutes, and two dom files set that: `__tests__/html/tag.dom.test.js`
(300 to 510 s) and `__tests__/html/element.dom.test.js` (200 to 340 s) in every landing of
2026-12-01. Each of their several hundred cases is one `compileSource` with
`remotes: [{ path: 'HTML', service: domDocument }]`.

One such compile outside jest (`use :div = HTML`, `@test. = { e = div(id: "x") }`) is about
130 ms of `extract` and 350 ms of `compile`, nearly all of it the manifest, not the source. A
CPU profile's self time, three compiles: `mentions` (`src/super_calls.js:91`) 312 ms, `walk`
(`src/service_doc.js:397`) 290 ms, `intern` / `keyOf` (`src/type_enc.js`) 180 ms,
`documentShape` / `readSection` / `decodeEntries` / `readClass` (`src/service_doc.js`) 220 ms,
`parentView` (`src/super_calls.js:125`) 68 ms.

Want: a remote's document read once per document, not once per compile (and not once in
`extract` and again in `compile`): its parsed form kept by the document's identity. Then
`mentions` and `parentView`, which look more than linear in the manifest's classes. Measure the
two dom files before and after; no behaviour changes, so the suite as it stands is the test.
