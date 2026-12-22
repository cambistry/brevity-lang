# File and Dir are services of the host — 2026-11-29

Decided in discussion. Builds on `file-views-and-codecs-2026-11-27.md` ("What runs where": File
and Dir are host actors; views are the program's), `board-host-2026-11-27.md` as revised by the
plover decisions in `a-thin-node-host-for-compiled-programs`, and `a-use-path-names-an-actor-not-its-file`.
Settles where File and Dir come from, which those left open.

## Built into the host, as HTML is into the browser

`File` and `Dir` are services the host itself provides: plover on Node, and whatever host a program
runs under elsewhere. They are not in the language, not a package, and not a module an app ships
beside its root.

```brevity
use File, Dir

columns = File[Lines]("./columns")
tickets = Dir[TicketFile]("./tickets/*.md")
```

`use File, Dir` is the honest form: the program says it needs them, and the host exposes them
under those names, as a browser exposes `HTML`. The compiler does nothing for them that it
doesn't do for `HTML`: the host supplies their documents. A host without a file system refuses
them (the browser: `the-browser-refuses-file-and-dir`).

## Every actor uses them, not only Brevity

An actor beside an app (a `.mjs` module, `plover/host.mjs`) reads and writes files through the
host's `File` and `Dir`, by messages to them, never through Node's `fs` directly. So each path has
one representative (`every-file-on-one-path-reaches-one-representative`), which serialises the
writes that pass through it and checks versions, whoever the writer is.

A bare name is a service address (`a-use-path-names-an-actor-not-its-file`); `File` and `Dir` are
the host's.

## A File names a file; a `use` names an actor

| | Names | Path |
|---|---|---|
| `use X = "./x"` | the actor `x`, in whatever language | no extension |
| `File("./x.json")` | that file | its extension |

Both read `./` and `../` from the file that uses them, and `/` from the app's root (superseded for `/` by file-and-dir-absolute-paths-2026-12-16.md: the file system's root).

## Grants

An app's own tree, from its root down, is granted by default: its config, its data, its build.
A path outside it needs a grant (`design-where-a-host-s-grants-come-from`). No host checks grants
yet.

## The build folder holds no state

`.plover-build/` is disposable: it can be deleted whole. A cache may live there; state an app keeps
does not.

## A config file is read as Text

```brevity
use File

config = File("./config.json")
```

A File is made at run time, by a call to the host's `File`; no `use` form binds one. A sugar
that does it in one `use` line may come later.

An app's config is fetched as its Text. Parsing it (JSON or any other format) is outside this
sequence of tickets.

`config` is the File, an actor, not a copy of its Text, so it is written as any cell is:

```brevity
config <- "<NEW CONFIG>"     // one unconditional write of the whole file
```

Access control comes later; for now any File in reach can be written.

## An app keeps state wherever it wants

It's a file system. An app writes its state to any path in its tree it chooses; the host names no
special place for it, and nothing stands between the app and the path. Only the build folder is
off limits for state, being disposable.
