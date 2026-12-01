---
created: 2026-11-29
---
# The browser should address a script by its path without its extension

From `a-use-path-names-an-actor-not-its-file` (2026-11-29), which changes how `use` paths are
written but not how any host resolves files.

Today: `<script type="text/brevity" src="/factory.bv">` loads a real file, and the browser
runtime derives the script's address from the URL with the leading `/` stripped: `factory.bv`
(`src/codegen/browser/runtime.js`, "Address scheme"). Browser and DOM tests use `factory.bv`,
`app.bv` as addresses.

Want: the script's address follows the `use` spelling, `/factory`: the URL without its
extension, rooted at the page. `src` stays a real file URL. A `use` of `"/factory"` reaches the
script.

Related: opre (`a-thin-node-host-for-compiled-programs`) and Tensile take the same rule.
