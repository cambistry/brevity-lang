---
created: 2026-12-17
---
# A file-level destructure of a tuple local asks a type for a hidden name

At file level:

```brevity
p = (1, k: "a")
n, :k = p
```

fails to compile: `'k__body' needs a type: nothing gives its slot one. Write it: 'k__body T'` (`src/validate.js:2185`). `k__body` is an internal name the user never wrote. The same two lines inside a function body compile.

This is the Tuples example in `LANGUAGE_OVERVIEW.md`.

Expected: it compiles as it does in a body, or at least the error names what the user wrote (`k`).

Found in the correct-code-documentation pass.
