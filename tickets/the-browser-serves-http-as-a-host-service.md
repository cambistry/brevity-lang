---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-browser-serves-http-as-a-host-service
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
2. The browser and the wire host (wire/host.mjs, on Node, which has `fetch`) serve it, each as a
   service of its own, as the host serves `File` and `Command`: nothing of it is in the protocol.
   An actor the wire host runs reaches it by a message to `HTTP`, whatever language it's compiled
   to; an erlang or rust actor outside that host has none. A host without it refuses `use HTTP`, as
   the browser refuses File. (Written so at the send-back, 2026-12-27: the decision first said
   erlang and rust refuse it until a port.)
3. Nothing new for many reads: a function per card sends its read and writes a cell with the
   reply; a slot or hole on that cell fills the card. A gap found doing it is filed.
4. The JS grant stays synchronous: the service is the way to do I/O.

## Done

Built as the decisions say (notes/http-is-a-host-service-2026-12-27.md, on the branch).

- **The browser** (src/codegen/browser/runtime.js, dom_documents.js): `httpDocument`, served as
  `HTTP` beside `JS`; its address reads the URL with `fetch` and replies the body as Text when
  it's answered, `ex: { get: 'status 404' }` for a status not 2xx, `{ get: 'failed' }` for no
  response, `unhandled` for any other op. The URL arg is unescaped as any Text arg is; the body is
  replied escaped, as a Text on the wire is (`_bv_text_esc`), as wire's is.
- **The wire host** (wire/http.mjs, host.mjs): the same service, the host's own as `Command` is,
  answered to any actor it runs, whatever its language; `start`'s `fetch` option is a stand-in for tests. So erlang and rust actors under
  wire have it too; a host without it refuses `use HTTP` (no document: `'HTTP' has no type`).
- **Many reads at once (decision 3) holds, with a detail now in the note:** reads overlap when the
  calls making them are fired, a silent function sent off with `f(u)...`, writing a cell. A call
  that waits and an `over` take them one after another (wire, three reads of 100 ms: 310 ms
  either way; fired, all in by 150 ms).
- **Found on the way, fixed:** the dom harness (src/codegen/browser/harness.js) took replies only
  when a test sent a message, so a reply later than a send's two ticks (a read over the network)
  was lost if nothing was sent after it. It has `drain()`.
- Tests: `__tests__/wire/http/http.test.js` (js, erlang, rust: bound, a function's whole value, an
  escaped body, two reads in one function, a failed read failing its function; to `HTTP` directly:
  two in flight answered slow last, a 404, no response, an op not `get`);
  `__tests__/browser/http.dom.test.js` (cells two fills write, a handler bound and whole, escaping,
  a failed read, and `HTTP` directly: 404, no response, unhandled).

### Probed

In WebKit (a page compiled in the browser) and on wire's js; `main` has no `HTTP` (`use HTTP`:
`'HTTP' has no type`), so every shape below is new.

| Shape | branch |
|---|---|
| `atFile Text = HTTP.get("a.txt")` at file level | the body |
| `over([...]) (u Text) -> HTTP.get(u)` in a lambda | each body, in order |
| `use :get = HTTP`, `get("b.txt")` destructured | the body |
| `Reader = (url Text) -> *{ @body = { return HTTP.get(url) } }`, a class's handler | the body |
| a function writing a cell, `later! = () -> { live <- HTTP.get(…) }`, followed by `{{ live }}` | live, filled |
| a handler with a URL param, bound and as its whole value | the body |
| a 404 in a handler | the handler fails (`ex: { load: 'error' }`) |
| three reads by calls / by `over` / fired (`sa...`), wire | 312 ms / 311 ms / in by 150 ms |
| erlang and rust actors under wire (`http.test.js`) | as js |

Not probed: a URL whose Text holds an escaped `\` or `#<` (unescaped as any Text arg; no test page
path holds one); `HTTP` in the browser project's shared tests (none use it).

### Answered: the send-back of 2026-12-27

1. The browser's `HTTP` replies the body escaped (`_bv_text_esc`, src/codegen/browser/runtime.js).
2. The dom test's bodies are `a\#<x>` and `a\\b`: replied escaped (`a\\\#<x>`), and read whole by
   `@size = (url Text) -> Text.size(HTTP.get(url))` (6, 4). The wire test reads the same pair, on
   js, erlang and rust.
3. The document is written once, src/http_document.js; src/codegen/browser/dom_documents.js
   re-exports it as `httpDocument`, wire/http.mjs imports it as its `document`.
4. Decision 2 says what's built: the wire host's service, not the protocol's.
5. The page's other services reply Text unescaped, on `main` too: filed,
   `the-page-s-services-reply-text-unescaped` (Exterminate).

| body (characters) | browser before | browser now | wire js, erlang, rust |
|---|---|---|---|
| `a\#<x>` (6) | 5 | 6 | 6 |
| `a\\b` (4) | 3 | 4 | 4 |

## Sent back from review (2026-12-27)

A body holding a `\` is changed in the browser: its `HTTP` replies the body raw (`re: text`), and
the actor reads it as wire Text, escaped. Wire escapes it (`wireText`) and is right.

```brevity
one Text = HTTP.get("e1.txt")      \ the file holds a\#<x>
body.append!(<p>#{Text.size(one)}</p>)
```

| body (characters) | browser | wire js | wire erlang |
|---|---|---|---|
| `a\#<x>` (6) | `a#<x>` (5) | 6 | 6 |
| `a\\b` (4) | `a\b` (3) | 4 | 4 |
| `#<HTML:div:1>` (13) | 13 | 13 | 13 |

The dom test's `a\b #<x>` can't see it (`\b` is no escape). The JS grant drops it alike, on `main`
too (`eval("String.fromCharCode(97,92,35,60,120,62)")` reads `a#<x>`): the page's Text replies go
out unescaped. That is its own bug, not this ticket's.

1. The browser's `HTTP` replies the body escaped, as wire's does.
2. The dom test's bodies `a\#<x>` and `a\\b`, the values read checked by their size.
3. The service's document written once (`get`, Text to Text), imported by the browser and wire.
4. Decision 2 says what's built: wire serves `HTTP` to an actor on any target; a host without it
   refuses `use HTTP`.
5. Ready again with the full suite.
