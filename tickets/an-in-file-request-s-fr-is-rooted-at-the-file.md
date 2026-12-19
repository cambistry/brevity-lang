---
created: 2026-12-19
---
# An in-file request's `fr` is rooted at the file

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "A colon is mine; a bare name is my parent's". An address that leads with a colon is a
path from the reader's root; a file's actors share the file's namespace, and the compiler writes
each lexical reference as its root path.

Found 2026-12-19 on `main` e3078268f, the same on js, erlang and rust, and right under the rule:

```brevity
A = actor { @go = ()(:fr) -> { return fr } }
B = actor {
  @fn = ()(:fr) -> { return fr }
  @viaA = () : Text -> A.go()
}

@outerToB = () : Text -> B.fn()
@bToA = () : Text -> B.viaA()
```

| Call | `fr` |
|---|---|
| `outerToB` → B's `fn` | `:outerToB` |
| B's `viaA` → A's `go` | `:~B:viaA` |
| the file's body → B's `fn` | `:` |

The work is to pin the rule on every target and fix what breaks it, not to respell.

## Order

1 of 5 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-constructor` → `a-port-actor`).

- **Depends on** nothing.
- **Blocks** `a-use-name-is-the-file-s-own-in-an-address` and
  `an-inner-actor-names-the-actor-around-it-by-its-root-path`, which extend the rule, and
  `a-port-constructor`, whose boundary translates it.

## Work

- Tests for the table, and each reply routed back by its `fr`.
- An inner actor's lexical reference in a value is its root path: A's private `~h` handed out is
  `#<:A:~h>`, the file's own `~h` is `#<:~h>`. Probe each target; where a spelling is relative
  to the inner actor, fix it.
- An instance's: `#<:~Box:1:fn>` from anywhere in the file.
- A constructor's reply of itself is `:`, re-rooted by the first boundary
  (`{ re: ":", ty: "Box" }` held as `:~Box:1`). Probe what each target writes.
- What a file sends out keeps its colon (`fr: ":get"`, `:Box:1`): the host re-roots it as today.
  Nothing outgoing changes here.
- The runtimes route in-file with sentinels (js and rust call A from B as `__parent`; js reaches A
  through a `$get` of `:~A` sent `__child`). Those may stay, as long as no `fr` a handler
  reads shows one.

Test (js, erlang, rust, browser): the script above, each `fr` and reply, an inner actor's private
function value handed out and called back, and an instance's.
