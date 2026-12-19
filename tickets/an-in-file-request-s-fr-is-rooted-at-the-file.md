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

## Blocked

Waits on the note (2026-12-19, station mini). `notes/addresses-are-rooted-at-the-file-2026-12-19.md`
is on no branch here (`main`, `origin/main`, every `origin/t/*`): written on another station and
not pushed. The five tickets after this one in Queued cite it too.

The question it would settle: does the rule ("`fr` names the calling function by its path from the
file's root, no leading colon") reach only requests inside the file, or also the `fr` a file's
actors write on what they send out of it? Today both are one spelling (`erlCallScope`/`erlFrom`,
`ctx.sendFrom`; js and rust alike): a handler sending to a dependency writes `fr: ':get'`, an
instance `fr: ':Box:1'`, about 900 assertions in the suite. `an-address-from-beyond-a-file-leads-
with-double-colon` (an outside caller arriving as `::c`, "without the colon on in-file names")
reads as if outgoing ones change too.

Options:
- **A.** Push the note to `main`; this ticket follows it.
- **B.** Only in-file requests change (the ticket's three rows); outgoing `fr` keeps `:…` until a
  ticket of its own.
- **C.** Every `fr` a file writes changes (`@get`, `~Box:1`), the tests with it.

Leaning A; failing it, C, as the rule reads. Done: the worktree, nothing else. Next: per the
answer, the scope spelling in each target's `sendFrom`, then the reply routing by it.
