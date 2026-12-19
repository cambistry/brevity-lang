---
created: 2026-12-19
---
# An in-file request's `fr` is rooted at the file

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "A file is the root of its own namespace". Found 2026-12-19 on `main` e3078268f, the same on
js, erlang and rust:

```brevity
A = actor { @go = ()(:fr) -> { return fr } }
B = actor {
  @fn = ()(:fr) -> { return fr }
  @viaA = () : Text -> A.go()
}

@outerToB = () : Text -> B.fn()
@bToA = () : Text -> B.viaA()
```

| Call | `fr` seen today | Wants |
|---|---|---|
| `outerToB` → B's `fn` | `:outerToB` | `@outerToB` |
| B's `viaA` → A's `go` | `:~B:viaA` | `~B:viaA` |
| the file's body → B's `fn` | `:` | none |

Each target hands the callee the caller's scope as the file writes it (erlang `bv_call_scope_`, js
and rust alike), so it reads as internal to the callee. The routing beneath uses sentinels: js and
rust call A from B as `__parent`, and js reaches A through a `$get` of `:~A` sent `__child`.

## Work

- `fr` names the calling function by its path from the file's root, no leading colon: private
  names with `~`, public with `@` (the user, 2026-12-19). The body sends none.
- A reply's `to` is that `fr`, so each spelling routes back.
- `(:fr)` binds a request with none as null; its type is `(:fr)`'s own question
  (`a-request-s-fr-binding-is-nullable`, Inbox).
- Every place a scope is recorded by its `fr` (js `#_replyFrom`, subscriptions and `$unsub`)
  keeps working: by sender and id.
- Open in the note, a default taken here: the `@` in `fr: "@outerToB"`. If the note settles
  public names otherwise, follow it.

Test (js, erlang, rust, browser): the script above, each `fr`, a reply routed back to each, and
a subscription from an inner actor's function.

## Questions (2026-12-19)

The user pushed the note (a87d98fb) and confirmed the Queued order. Nothing below is decided: the
user reviews every question on this ticket (central design, no defaults). A first cut of js is
committed `WIP` on the branch, built on these readings.

1. Scope, my reading of the note and the tickets after this one: this ticket changes the `fr` of requests between a file's own
scopes, per "A file is the root of its own namespace". What leaves the file (a request to a
dependency, the host's `fr: ':get'`, `':Box:1'`) keeps today's spelling: the boundary's
translation is `a-use-name-is-the-file-s-own-in-an-address` (the `use` binding, both ways) and
`an-address-from-beyond-a-file-leads-with-double-colon` (the host adds and strips `::`; a
sibling's `@go` arrives outside as `/model/b.bv:go`).
2. `@`/`~` on the first segment only (`@inLambda:g`, `~Box:1:tell`, as the ticket's `~B:viaA`).
3. A public class's instance: `@Box:1:tell`.
4. An actor-level lambda: `:@0` is `@0`.
5. The body's call: `fr` null (`ty: 'null'`); `(:fr)` still typed Text.
6. Routing inside the file stays on the runtimes' sentinels and `_route`; only what `(:fr)` reads
   changes. Or should in-file routing go by the rooted addresses?
7. An instance's own code (its init) calling: `~Box:1`, not null?
8. A wire message with no `fr`: erlang's `":"` default kept?
