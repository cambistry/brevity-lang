---
created: 2026-11-27
---
# `File(path)` should be a host actor

Design: `notes/file-views-and-codecs-2026-11-27.md`, "What runs where", and
`notes/file-and-dir-are-host-services-2026-11-29.md` (built into the host, not a module an app ships). Depends on
`a-thin-node-host-for-compiled-programs` (done: `opre/`). Tests use `*.fs.test.js`
(`a-test-suffix-marks-tests-that-need-a-file-system`).

Want: `use File`; `File("p")` addresses a host actor holding the file's bytes, answering:

- `read`, replying `(text, version)`, the version a content hash;
- `write(text, if: version)`, replying `ok` or `conflict`; a write with no version is
  unconditional;
- `sub`, pushing `(text, version)` on every change, through it or on disk;
- metadata in its named lane: `:created_at`, `:modified`, `:path`.

opre provides it itself, as a browser provides `HTML`: under the bare name `File`, to a Brevity
program (`use File`) and to an actor beside an app (a `.mjs` module, by messages to `File`) alike.
A path keeps its extension: `./` and `../` from the file that uses it, `/` from the app's root.
A write counts as a write for `!`. No grants yet (`design-where-a-host-s-grants-come-from`).

js on Node first, then erlang and rust. The browser's refusal is
`the-browser-refuses-file-and-dir`.

## Decisions (2026-11-29)

- **A File is made at run time:** `config = File("./config.json")`, with `use File`. No `use`
  form binds a File; a sugar for it may come later, not in this ticket.
- **`<-` on a name bound to a File is this ticket's to fix:** one unconditional `write(text)` to
  the File (the probes found it rebinds the local address, or replies `unhandled` in a body).
- **One host, every target.** opre's File host (in JS) answers every target; erlang and rust
  only emit the messages. No target gets a file-system runtime; target tests use a js stand-in.
- **A missing file reads as `null`** (text and version), and so does its metadata. A `write`
  creates the file.
- **Metadata:** `:created_at` and `:modified` are Text, ISO-8601; `:path` is the path from the
  app's root, as written (`/tickets/x.md`).
- **Takes in `every-file-on-one-path-reaches-one-representative`:** one representative per
  path, whoever names it (two Files, two compilations, two apps in one host, a `.mjs` actor), and
  a `sub` from any of them sees every write, through the File or on disk. That ticket's Dir half
  goes to `dir-of-c-is-a-keyed-collection-of-files`.

## Done (2026-11-29)

- **The protocol** (`opre/file.mjs`, its document and the host's service): `$new(path)` gives a
  representative, one per resolved path, `#<File:N>`. It answers `read` → `(text, version)`, a
  sha-256 of the content, `null, null` when missing; `write!(text, if: version)` → `"ok"` or
  `"conflict"`; `$set(text)`, silent, for `f <- text`; `$as Text`; `created_at`, `modified`,
  `path`; and `$sub` on `read`, replying now and on every change through it or on disk (it
  watches the folder, so an editor's rename-over is seen). The write op is `write!`: a write
  takes `!`.
- **opre** (`opre/host.mjs`): a bare `use File` gets File's document; `route` delivers `File`
  and `File:…` to the service, resolving a path from the sender's file. A `.mjs` actor reaches
  it by posting to `File`. The binding's `created` hook hands opre an actor before its
  construction runs, so a File made at file level gets its reply.
- **The compiler**, for a name bound to an actor of a class from another file (a file's cell or
  a local; `src/validate.js lowerRemotePointerWrites`): `f <- v` is its `$set` (js, erlang,
  rust), `:x = f` asks for its member `x`, and `sub f.read` subscribes at `<address>:read`
  (js, erlang, rust). Each was a silent wrong path before: a rebind, a read of a local child's
  fields, a local child's `receive`. Erlang's subscription ids share the send sequence, so they
  can't collide with an awaited reply.
- Tests: `__tests__/services/file.fs.test.js` (every target, the host played by the test);
  `__tests__/opre/files/` (opre's File against real files: two apps on one path, a `.mjs`
  writer, a change on disk).
