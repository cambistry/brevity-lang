# Dir: names, entries and path — 2026-12-01

Decided in discussion. Supersedes, in `file-views-and-codecs-2026-11-27.md` ("Collections" and
"A glob is a key focus"): `keys`, `add!` and `remove!` on a Dir, and the glob stripping its fixed
parts from a key. Builds on `file-and-dir-are-host-services-2026-11-29.md`,
`type-views-get-and-put-2026-11-28.md` and `bracket-access-2026-11-30.md`.

## A key is a filename, relative to the glob's base

`Dir[C](glob)` keys each file by its path relative to the glob's **base**: its longest leading
directory with no wildcard. The glob narrows which files are listed and strips nothing.

| Glob | Base | Keys |
|---|---|---|
| `../tickets/*.md` | `../tickets` | `abc.md` |
| `../tickets/**/*.md` | `../tickets` | `a/b/abc.md` |
| `../tickets/*/notes.md` | `../tickets` | `x/notes.md` |

No base argument: a key that keeps a fixed directory comes from globbing one level up. Listing
relative to the program's working directory, as glob libraries do, would make a key depend on
where the program runs.

Keys under a type of their own (`Dir[K, C]`) wait for this form to land; the proposal is in the
ticket `a-dir-keyed-by-a-type-over-its-filenames`.

## Entries and members don't share names

An entry is reached only by `[k]`: its address is `Dir:N:[k]` (`bracket-access-2026-11-30.md`).
Dot and named destructure reach the Dir's members. A file named `path` or `names` shadows
nothing:

```brevity
tickets["path"]          // the entry: a file named path
tickets.path             // the member: the Dir's base
```

So a Dir is not an Object of names to files. `x, y = tickets` and a loop over `tickets` don't
reach its entries; a program iterates `tickets.names` and indexes.

## Members

- **`names`**: the keys, sorted. Named for both forms: filenames here, a key type's values later.
- **`path`**: the base, from the app root, as a File's `path` is. The construction's reply
  carries it beside the address, and the Dir answers it as a member:

```brevity
tickets, :path = Dir[TicketFile]("../tickets/*.md")
:path = tickets
```

## Creating and deleting are the entry's, as a File's

A Dir has no `add!` or `remove!`. Each entry is a `File[C]` and is created and deleted as any
File is:

```brevity
tickets[k] <- doc                        // creates or replaces
r = tickets[k].write!(doc, if: null)     // creates only if absent; "conflict" if it exists
tickets[k].delete!                       // File's delete
```

- **File gains `delete!`,** with `if:` as `write!` has it: `"ok"`, or `"conflict"` when the
  file's version isn't `if`. Deleting an absent file is `"ok"`.
- Writing a key creates the directories it names. A key the glob can't match is a failed write.

## Subscriptions

| Form | Hears |
|---|---|
| `sub tickets.names, (ns List[Text]) { … }` | the listing: a file created, deleted or renamed |
| `sub tickets, (k Text, doc C \| null) { … }` | every entry's content, one change at a time; `null` on a delete |
| `sub tickets[k], (doc C \| null) { … }` | one entry |

The Dir holds no whole value, so `sub` on the Dir itself is free to mean "an entry changed, and
which". Under `**`, every subscription is recursive.

## Unchanged

- A missing entry reads `null`.
- One Dir representative per path, in any compilation; an entry is the File representative of its
  path, so a File and a Dir entry on one path reach the same one.
- `tickets[k]` builds the entry's address and sends nothing.
