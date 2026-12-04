---
created: 2026-11-27
commit: https://github.com/cambistry/brevity-lang/commit/f9967300505dfd7e55d49f260270650db8b0b5c9
---
# `Dir[C]` is a keyed collection of Files

Second of three: after `file-deletes-and-the-host-s-dir-lists-and-watches`, before
`a-dir-entry-s-views-chain`. Design: `notes/dir-names-entries-and-path-2026-12-01.md`, which
supersedes the Dir parts of `notes/file-views-and-codecs-2026-11-27.md`; File and Dir as host
services: `notes/file-and-dir-are-host-services-2026-11-29.md`; entries:
`notes/bracket-access-2026-11-30.md`.

```brevity
use File, Dir
tickets, :path = Dir[TicketFile]("../tickets/*.md")
ns List[Text] = tickets.names
doc = tickets[name]                          // a File[TicketFile]; null when missing
tickets[name] <- TicketFile("# T\n")         // creates or replaces
r = tickets[name].write!(doc, if: null)      // creates only if absent
tickets[name].delete!
sub tickets.names, (ns List[Text]) { … }
sub tickets, (k Text, d TicketFile | null) { … }
sub tickets[name], (d TicketFile | null) { … }
```

Want, on js, erlang and rust, against the host's Dir:

- `Dir[C](glob)` binds a typed address; the construction's reply also carries `path`, and
  `:path = tickets` / `tickets.path` read it.
- `tickets.names` reads the listing as `List[Text]`.
- `tickets[k]` is the entry's `File[C]` typed address, built without a send. A read, `<-`,
  `write!`, `delete!` and `sub` go to it, through `C`'s encode and decode, as on a File.
- `sub tickets` hears `(k Text, d C | null)` per entry change, decoded as `C`.
- A Dir isn't an Object: no destructure or loop reaches its entries.

Not here: keys under a type (`a-dir-keyed-by-a-type-over-its-filenames`); chains through an
entry's views (`a-dir-entry-s-views-chain`).

## Decisions (2026-12-01)

In `notes/dir-names-entries-and-path-2026-12-01.md`: keys are filenames relative to the glob's
base, with no stripping and no base argument; `path` gives the base; no `add!` or `remove!`,
since create and delete are the entry's, as a File's; `names` is the listing; `sub` on the Dir
hears every entry's content. A Dir's entries and members are apart, by the brackets.

## Decisions (2026-11-29)

- **An entry is a part of the Dir,** as a field is of a value: a typed address for its File, no
  message sent.
- **Globs are standard `*` and `**`.** Writing a key creates the directories it names; a key the
  glob can't match fails to write. `sub` watches recursively under `**`. Keys come back sorted.
- **A missing entry reads as `null`.**
- **One Dir representative per path.**

## Decisions (2026-12-01, while building)

- **`tickets[k] <- v` is sent as an unconditional `write!`,** not a File's silent `$set`, so the
  write is answered and a read after it sees it.
- **An entry isn't held as a value** (`f = tickets[k]` is a compile error): it is read, written,
  sent `read`, `write!` or `delete!`, or subscribed to. Holding one waits on
  `a-dir-entry-is-held-as-its-file`.
- **`tickets, :path = Dir[C](…)` works in a function;** at file level a destructure isn't a
  form for any value (`a-destructure-at-file-level-binds-cells`). `:path = tickets` works at
  both.
