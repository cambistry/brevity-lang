---
created: 2026-12-01
---
# A Dir should be able to be keyed by a type over its filenames

After `dir-of-c-is-a-keyed-collection-of-files` lands.

Today: `Dir[C]`, by that ticket, keys by the filename relative to the Dir (`a/b/x.md` under `**`).

Expect: a two-type form, `Dir[K, C]`, whose keys are a type over those filenames.

Proposal (from the 2026-12-01 discussion, not yet settled):

```brevity
type Slug(Text) {
  from = (name Text) -> Slug | null     // "abc.md" → Slug("abc"); null: not in the collection
  name = (s Slug) -> Text               // Slug("abc") → "abc.md"
}
use tickets = Dir[Slug, TicketFile]("../tickets/*.md")
```

- The compiler checks that `K` has both entries.
- A filename whose `from` is `null` isn't listed; a write where `from(name(k)) != k` fails.
- Names are relative to the Dir, so one key type serves any Dir.
- Needs `from` to return `T | null`; today it returns a whole `T`.
- Considered: with no entries, `K`'s stored text fills the glob's `*`. Held back for the explicit form.
