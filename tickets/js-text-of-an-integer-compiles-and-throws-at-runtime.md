---
created: 2026-12-13
---
# js: `Text(n)` of an Integer compiles and throws at runtime

`Text(n)` of an Integer at file level compiles on js and throws as it runs:
`TypeError: Cannot read properties of undefined (reading 'length')` in `BvObject.one`, which
the build calls with the Integer itself as a tuple (`BvObject.one(this.#b_n, "_")`). Found
while working `the-bv-board-builds-and-runs-on-rust`; js codegen is untouched there.

```brevity
use Process = "/system/process"

n = 2
Process.write(text: "n " + Text(n) + "\n")...
```

No test or doc uses `Text(…)` of a value: if it isn't a form, it's an ordinary compile error;
if it is (a Text of the value, as interpolation gives), it gives that on every target.
