---
created: 2026-12-01
---
# Design: reading an actor's own protected and private entries

From `a-subscript-works-inline-wherever-a-value-does` (the user, 2026-12-01: deferred). Inside an
actor, `self["k"]` reads its public `@[key]`; nothing spells its protected `[key]` or private
`#[key]` (`self::["k"]` and `#["k"]` don't parse, and a bare `["k"]` is a list literal).

Options: `self["k"]` reaches the most private entry that exists, as a bare name reaches the most
private function, with `self#["k"]` for the private one; or sigils before the bracket, mirroring
the wire tokens (`self~["k"]`, `self#["k"]`).
