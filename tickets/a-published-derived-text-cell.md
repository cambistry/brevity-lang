---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/5d3a11bb087d4cdb04888c084dbcd840e0555b3f
---
# A published derived cell: `@label = "Count: {{ @count }}"`

Split from `for-reactive-text-interpolation-beyond-element-content` (its step 3). Needs
`live-text-string-literals` first. Design: `notes/live-text-holes-2026-12-05.md`; the
decisions are the user's, 2026-12-05.

**Want:**
- `@label &Text = "Count: {{ @count }}"` is a read-only reference cell, a subscription source
  with no DOM involved. `@label = "Count: {{ @count }}"` means the same (the type is
  inferred).
- `@label Text = "…{{ }}…"` and `@label *Text = "…{{ }}…"` are compile errors.
- `@label = -> "…"` stays a handler.

**Tests,** on js, erlang and rust: a subscriber to `@label` gets the first value, then each new
one as `@count` changes; reading `@label` reads its current text; the two refusals.
