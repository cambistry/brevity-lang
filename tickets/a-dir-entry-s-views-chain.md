---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/a54ef78b1fda986fef1113201ee8ba8e66daae81
---
# A Dir entry's views chain

Third of three, split from `dir-of-c-is-a-keyed-collection-of-files`; after it. Design:
`notes/type-view-chains-2026-11-29.md`, `notes/type-views-get-and-put-2026-11-28.md`,
`notes/dir-names-entries-and-path-2026-12-01.md`.

```brevity
tickets[slug].front_matter.status <- "review"
tickets[slug].front_matter.status!("review")
tickets[slug].body <- edited
s Text = tickets[slug].front_matter.status
```

Want: reads and writes through an entry's views and fields work as on a File cell: a read goes
through each get; a write is one versioned read, put through each view, write, and a put that
fails fails the write. js, erlang, rust.
