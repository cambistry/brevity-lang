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

Done when: a dom test reads URLs the test page serves (several in flight, a 404, a bad host), and
a wire test reads them through a stand-in `fetch`, on every target wire runs. The board's use of it
is `the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (split, the user, 2026-12-27); the
limits below are that ticket's.

## GitHub's limits (the board's, for its done-when)

The board's two `api.github.com` calls a load (the head commit, the tree) count against
unauthenticated REST's 60 an hour per IP (`x-ratelimit-limit: 60`): about 30 loads an hour, on both
boards today. Ticket reads are `raw.githubusercontent.com`, a CDN (`max-age=300`) outside that
count, but throttled by limits GitHub doesn't publish: every open ticket (~380) each load could hit
them. So the board, reading every ticket:
- sends its API calls conditionally (`If-None-Match` with the last ETag): a `304` isn't counted;
- reads each ticket at its blob sha (the tree gives it) and caches it by that sha, reading again
  only the files that changed.
The same applies to site/board-js/, which has the API ceiling now.

## Decisions (2026-12-27, the user)

1. `use HTTP`; `HTTP.get(url)` replies a `Text`, the response's body; a failed request (no
   response, or a status not 2xx) replies an `ex`. A richer Response (status, headers) later.
2. The browser and wire (Node, which has `fetch`) serve it; erlang and rust refuse `use HTTP`
   until a port, as the browser refuses File.
3. Nothing new for many reads: a function per card sends its read and writes a cell with the
   reply; a slot or hole on that cell fills the card. A gap found doing it is filed.
4. The JS grant stays synchronous: the service is the way to do I/O.
