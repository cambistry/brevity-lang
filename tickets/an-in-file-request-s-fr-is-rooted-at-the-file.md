---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-in-file-request-s-fr-is-rooted-at-the-file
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

## Done

Branch `t/an-in-file-request-s-fr-is-rooted-at-the-file`. Test: `__tests__/cam/rooted_addresses.test.js`
(js, erlang, rust, browser).

- **`fr`:** the table already held on every target; pinned by the test.
- **Function values:** a private function or a lambda an inner actor or an instance hands out is
  its root path, `#<:~A:~h>`, `#<:~Box:1:~f>`, `#<:~A:giveLam:@0>`, wherever in the file it's held
  (another inner actor given it holds it as it's spelled). A call through one reaches that actor's
  function, from the file or from another inner actor.
  - js writes it as it comes back from the child (`_fromChild`, its subscription reads too);
    erlang and rust where it's made (`bv_scope_at_`, `__scope_at`). Calls go to the actor its
    longest path names (`_callRooted`, `bv_rooted_send_`, `bv_rooted_call`).
  - erlang and rust: a payload address a published instance already wrote under its own address
    isn't put under it again (`cam/address_translation` stays green).
- **A constructor's reply of itself:** an instance as a value and replying `self` are
  `#<:~Box:1>`, `ty: ':~Box'`, on every target. The `:` it starts as isn't seen in the file.
- **erlang, found on the way:** a file with two names one case apart (`B`, `b`) didn't compile on
  `main` (`variable 'V_B' unsafe in 'case'`, the hydrate's variables). They're named by position.
- **Spelling:** the ticket and the note's "A's private `~h` is `:A:~h`" write a private singleton
  without its `~`; the note's own `:~B:viaA`, and a private singleton as a value (`#<:~s>`), have
  it. The branch writes `:~A:~h`. The note line wants the `~`.
- **Not here:** a call from outside the file through a handed-out private function answers
  `unhandled` on `main` and the branch, the file's own `~own` included: filed
  `a-handed-out-private-function-called-from-outside-the-file-is-unhandled` (To Do). A value
  passed into an instance (`#<..:r:@0>`) is `an-inner-actor-names-the-actor-around-it-by-its-root-path`'s.

### Probed

The test's two scripts, run on each target; rust on `main` from the same shapes probed before the
change.

| Shape | `main` js | `main` erlang | `main` rust | branch (js, erlang, rust, browser) |
|---|---|---|---|---|
| `fr` table (`:outerToB`, `:~B:viaA`, `:`) | ✓ | compile error (`B`/`b`) | ✓ | ✓ |
| instance as a value, `self` replied | `#<:~Box:1>` | compile error | `#<:~Box:1>` | `#<:~Box:1>` |
| A's `&h` | `#<:~h>` | `#<:~h>` | `#<:~h>` | `#<:~A:~h>` |
| file's `&own` | `#<:~own>` | `#<:~own>` | `#<:~own>` | `#<:~own>` |
| instance's `&f` | `#<:~f>` | `#<:~f>` | `#<:~f>` | `#<:~Box:1:~f>` |
| A's lambda | `#<:giveLam:@0>` | `#<:giveLam:@0>` | `#<:give:@0>` | `#<:~A:giveLam:@0>` |
| instance's lambda | `#<:handLam:@0>` | `#<:handLam:@0>` | `#<:give:@0>` | `#<:~Box:1:handLam:@0>` |
| file calls A's / instance's value | `ex: error` | `ex: error` | `as Integer: got null` | 5, 8 |
| file calls A's / instance's lambda | `ex: error` | `ex: error` | `as Integer: got null` | 2, 3 |
| K given both, calls each | `ex: error` | `ex: error` | `ex: error` | 13 |
| K holds the instance's | `#<:~f>` | `#<:~f>` | `#<:~f>` | `#<:~Box:1:~f>` |
| subscription to a handler reading it | — | — | — | `#<:~Box:1:~f>` |
| call from outside the file (`to: ':~A:~h'`, `':~own'`) | `unhandled` | `unhandled` | `unhandled` | `unhandled` (filed) |

Not probed: a value handed through two levels of instance, or kept and called later
(`an-inner-actor-names-the-actor-around-it-by-its-root-path`); a handed-out public function (no
form names one: `&pub` doesn't resolve).

## Note from review (2026-12-19, accepted)

- Follow-up: `a-call-through-a-function-value-of-an-actor-nested-in-an-inner-actor-errors-on-js-and-erlang` (Queued).
- The note's "A's private `~h` is `:A:~h`" wants the `~` (`:~A:~h`, as built): raised with the
  user, not yet confirmed.
