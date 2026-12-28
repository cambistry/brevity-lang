---
created: 2026-12-27
---
# The browser serves HTTP as a host service

Found writing the board's page in Brevity (site/board/, 2026-12-27). A page in Brevity has no
way to read a URL except through the JS grant (`use :eval = JS`), whose `eval` replies at once:
a synchronous XHR, one read after another. Given a Promise it replies `[object Promise]`
(src/codegen/browser/runtime.js, the `JS` address). The board reads each ticket at about 290 ms,
so it reads none (titles from slugs, no dependency `!`): every open ticket would take about two
minutes. The JS board (site/board-js/) reads them as their cards scroll into view.

Brevity isn't what's synchronous: a call is a message and its reply comes when it comes. What's
missing is the service. `File`, `Dir` and `Command` are services the host provides, as the browser
provides `HTML` (notes/file-and-dir-are-host-services-2026-11-29.md,
notes/command-is-a-host-service-2026-12-15.md): HTTP is the browser's, by the same pattern.

```brevity
use HTTP

text Text = HTTP.get("https://raw.githubusercontent.com/cambistry/brevity-lang/kanban/columns")
```

Each read is a message, its reply a Text, or an `ex` for a failed request; many in flight at once,
each replying as it's answered. With it, the board reads every ticket at once and fills each card
as its reply arrives (a slot or hole on a cell the reply writes).

Design questions, the user's before code (addressing and the namespace, central design):
1. The name and surface: `HTTP` with `get` (and `post`, headers, status?), or a `fetch` closer to
   the browser's; the reply's type (`Text`, a `Response` with `status` and `text`?).
2. Whether a host without it (wire, erlang, rust) refuses it, as the browser refuses File, or
   serves it too (wire on Node has `fetch`).
3. How a page writes many reads at once and takes each reply as it comes: a function per card
   writing a cell, or `over` with a reply per item, and whether anything new is needed for it.
4. Whether the JS grant should also await a Promise its code returns: narrower, and an escape hatch
   rather than the service.

Done when: the board's page (site/board/) reads every ticket's title and `depends_on` through it,
with the `!` as the JS board has it, and a dom test reads a URL the test page serves.
