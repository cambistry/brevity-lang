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
