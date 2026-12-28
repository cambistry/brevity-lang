# HTTP is a service of the host — 2026-12-27

Decided with the user. Follows `file-and-dir-are-host-services-2026-11-29.md` and
`command-is-a-host-service-2026-12-15.md`: a service the host provides by a bare name, as a browser
provides `HTML`.

## Decision

- **`use HTTP`; `HTTP.get(url)` replies a `Text`,** the response's body. A failed request replies an
  `ex`: a status not 2xx, `{ get: 'status 404' }`; no response, `{ get: 'failed' }`. A call that
  receives it fails in turn, as any call does. A richer reply (status, headers) is later work.
- **The browser and the wire host serve it,** each as a service of its own: the wire host
  (wire/host.mjs, on Node) as it serves `File` and `Command`. Nothing of it is in the protocol: an
  actor reaches it by a message to `HTTP`, so any actor the wire host runs has it, whatever its
  language, and one outside a host that serves it has none. A host without it refuses `use HTTP`,
  as the browser refuses `File`.
- **Brevity needs nothing new for many reads.** A read is a message; its reply comes when the
  response does. Many are in flight at once when the calls that make them are fired: a silent
  function per item (`load. = (u Text) -> { cell <- HTTP.get(u) }`) sent off with `load(u)...`,
  writing a cell with its reply, and a hole or slot on that cell follows it. A call that waits
  (`f!()`, a function's value) and an `over` each take their reads one after another: measured on
  wire, three reads of 100 ms took 310 ms through either, and were all in by 150 ms fired.
- **The JS grant stays synchronous** (`use :eval = JS`): the service is the way to do I/O.

## Why

A page in Brevity read a URL only through the JS grant, whose `eval` replies at once: a synchronous
XHR, one read after another (about 290 ms each, from GitHub). The language was never the limit: its
calls are messages, answered when they're answered. What was missing was a service to send them to.

## Open

- The reply's richer form: a `Response` with `status`, `headers` and `text`, and the request's
  method, headers and body (`post`).
- Ports beyond the browser and wire.
