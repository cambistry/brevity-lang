---
created: 2026-12-01
---
# A Dir entry is held as its File

From `dir-of-c-is-a-keyed-collection-of-files`. There an entry, `tickets[k]`, is read, written,
sent `read`, `write!` or `delete!`, or subscribed to; `f = tickets[k]` is a compile error.

Want: `f = tickets[k]` binds the entry's address, `Dir:N:[k]`, as a `File[C]`, built without a
send, so `f` is used as any `File[C]` is. js, erlang, rust: an address value built from the
Dir's and the key's token on each target.
