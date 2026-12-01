---
created: 2026-11-27
---
# `Dir[C]` should be a keyed collection of Files

Design: `notes/file-views-and-codecs-2026-11-27.md`, "Collections" and "A glob is a key focus",
as revised by `notes/type-views-get-and-put-2026-11-28.md`; File and Dir as the host's
services: `notes/file-and-dir-are-host-services-2026-11-29.md`. Depends on
`file-of-c-binds-a-typed-address` and, for `.front_matter.status <-`,
`a-field-through-a-view-of-its-own-type-is-a-reactive-chain`.

```brevity
tickets = Dir[TicketFile]("../tickets/*.md")
tickets.keys
body = tickets[slug].body
tickets[slug].front_matter.status!("review")
tickets.add!(slug, TicketFile.front_matter(TicketFile("# T\n"), (status: "inbox")))
tickets.remove!(slug)
```

Want:

- `Dir[C]("p")` is a typed address over a Dir host actor answering `keys`, `add`, `remove!` and
  `sub` on the listing.
- `tickets[k]` is a `File[C]` typed address for the entry.
- A glob narrows the keys and strips its fixed parts (`slug.md` reads as `slug`).
- Writing a new key creates the file; a key that can't fit the glob is a failed write.

js, erlang, rust.

## Brackets (2026-11-30)

Settled in `notes/bracket-access-2026-11-30.md`. In this ticket's scope:

- **A subscript holds any expression,** so `tickets[slug]` parses (today only a literal number
  or text does).
- **A Dir entry is an address:** `tickets[k]` builds `Dir:N:[k]`, the entry's `File[C]` typed
  address, and sends nothing; a read, `<-` and `sub` send to it. A key holding a colon is
  quoted with its brackets: `Dir:N:'[a:b]'`.

Not in scope: a custom type's `[key]` / `set [key]` and an actor's `@[key]`, which are
`design-bracket-access`, after this.

## Decisions (2026-11-29)

- **An entry is a part of the Dir,** as a field is of a value: a typed address for its File, no
  message sent, written by the rules of `notes/type-view-chains-2026-11-29.md`. (How it is
  written in source is the open bracket question.)
- **`add!` creates without overwriting:** `tickets.add!(k, v)` writes only if `k` is absent, and
  otherwise fails with `exists` (the host's write on condition the file doesn't exist). Writing
  an entry creates or replaces it. Programs get no other `add`.
- **Globs are standard `*` and `**`.** A key is the matched path with the glob's fixed prefix
  and suffix stripped (`tickets/**/*.md` gives `a/b/slug`). Writing a key creates the
  directories it names; a key the glob can't match fails to write. `sub` watches recursively
  under `**`. Keys come back sorted.
- **A missing entry reads as `null`.**
- **One Dir representative per path** (the Dir half of `every-file-on-one-path-reaches-one-representative`):
  two Dirs on one path, in any compilations, reach the same one, and a `sub` from any sees every change.
- **The listing is subscribed as `sub tickets.keys`;** an entry's changes by subscribing to the
  entry. (Revisit with the bracket design.)

## Blocked (2026-12-01)

Waits on the user, who wants to look at this ticket before work starts. Nothing is built (no
branch).

Question: split it in three, each landing on its own? My leaning, yes:
1. The host's Dir service in opre (`opre/dir.mjs` beside `opre/file.mjs`): globs to keys, `keys`,
   `add!` (no overwrite, `exists`), `remove!`, entries at `Dir:N:[k]` that are the File
   representatives, one Dir per path, `sub` on keys; tested as an opre actor.
2. The compiler: `Dir[C](glob)` binds a typed address; `tickets[k]` reads and `tickets[k] <- v`
   writes an entry as a `File[C]`, through `C`'s encode and decode.
3. Chains through an entry's views (`tickets[slug].front_matter.status!("review")`), by the
   view-chain rules.
Or one ticket, on one branch.
