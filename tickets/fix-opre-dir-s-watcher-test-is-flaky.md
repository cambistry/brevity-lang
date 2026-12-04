---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/91509fe43cb76164e5b01daf5e6178c3a03574b8
---
# Fix: opre Dir's watcher test is flaky

`__tests__/opre/files/dir.test.js`, "a watcher of names hears them now, and again on a create or
delete", fails about one run in four when the whole opre project runs (twice on 2026-12-02, once
blocking a landing), and passes when rerun or run alone. Its `until` gives up before the
watcher's push for the created `e.md` arrives: the only message seen is another test's
(`File:1:read`).

```
Expected value: {"from": "Dir:1:names", "id": "n", "re": [["a.md", "b.md", "e.md"]], …}
Received array: [{"from": "File:1:read", "id": "s", "re": [null, null], …}]
```

Want: the test waits on the watcher deterministically (or opre's Dir watch reports a create
reliably under load), so the opre project is green every run.
