---
created: 2027-01-02
---
# A `{{ }}` hole that reads no cell should be warned

From the review of `fix-a-hole-reading-a-param-says-the-param-is-not-defined` (the user, 2027-01-02).
Waits on that ticket, which makes a hole reading a param compile.

Today: a `{{ }}` that reads no cell compiles (or, reading a param, is refused until that ticket
lands) and nothing says it can't change. It makes a subscribable value that never updates
(notes/a-live-hole-reads-what-is-in-scope-2027-01-02.md):
```brevity
use document
use :p = HTML
row = (i Integer) -> <p>{{ i }}</p>
document.body().append!(row(1))
```

Expect: a warning on the compiler's channel (`warn` in src/warnings.js, as src/empty_blocks.js
does), at the hole's line, in the front end, the same on every target, e.g.
`A '{{ }}' hole reads no cell, so it never updates: write '#{ i }' or '{ Text(i) }' (line 3)`.
The same for a hole in a live string and in an attribute. Tests: the warning for each place, and
none for a hole that reads a cell, alone or beside a param.
