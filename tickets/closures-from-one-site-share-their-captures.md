---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/closures-from-one-site-share-their-captures
blocked: design
---
# Fix: closures from one site share their captures

Found discussing `an-overload-that-reads-its-function-s-names-is-no-value` (2026-12-18). On
`main` (2bfac507), js, erlang and rust alike.

Problem:

```brevity
term H(fn: () -> (Integer))
L = *{
  h *H = H(fn: () -> 0)
  @keep! = (f () -> (Integer)) -> { h <- H(fn: f) }
  @later = { return h.fn() }
}
la = L()
lb = L()
@make! = (n Integer, slot Integer) -> {
  g = () -> n
  if (slot == 0) { la.keep!(&g) } else { lb.keep!(&g) }
}
@callA = { return la.later() }
@callB = { return lb.later() }
```

`make!(1, 0)`, `callA` replies `1`; then `make!(2, 1)`, and `callA` replies `2`: the closure `la`
holds reads the second construction's `n`. Every closure a lambda site makes is one address
(`#<:make!:g>`) and one capture slot per name on the actor (`_cap__lambda_0_n`), which each
construction overwrites. The layout is `notes/session-2026-03-20.md`'s ("captured values = entries
in `self.state` under deterministic keys"), chosen so actor state serializes; that closures share
their captures follows from it and no note decides it.

Expect: each construction is a closure of its own, its captures its own, on every target; a runtime
test (the shape above: `callA` `1` after both constructions).

## Decision

2026-12-19, with the user: option 1, captures stay home, one set per construction, its id in
the closure's address (`#<:make!:g:7>`). When a construction's captures are dropped is a follow-up.

## Options considered

1. Captures stay home, one set per construction: each construction an id in its address
   (`#<:make!:g:7>`), its captures kept under it. Captured values never leave the actor, and state
   serializes as now; the sets accumulate, so this needs a lifetime: when a construction's
   captures are dropped. Leaning this.
2. Captures travel in the value: a closure is its address and its captured values, sent with
   its args. Nothing accumulates; whoever holds the closure holds what it captured (a private
   value crossing to another actor), and a function value's wire form changes.

An overload in parens that reads its function's names captures by the same means
(`an-overload-that-reads-its-function-s-names-is-no-value`, decision A): fixed here, fixed for
both.

## Done

The ticket's program is written `L = () -> *{` (a class) on `main` today.

- Each construction of a closure that captures is its own: its site's address with an id last,
  counted per site (`#<:make!:g:1>`), its captures kept under it by the actor that made it. A
  call through the address reads that construction's captures. One that captures nothing keeps
  its site's address. `notes/closures-per-construction-2026-12-20.md` (on the branch).
  - js: `#_capNew` / `#_caps`; `_bv_arm` and `_bv_cap_key` (`runtime/wire.js`) read the id where
    an address becomes an arm (dispatch, `_sel`, `_armOf`, `#_downArgs`); the arm reads
    `_capSet`.
  - erlang: `bv_cap_new_`; `bv_lambda_arm_`'s last clause reads the id (`bv_cap_arm_`) and notes
    the construction; the arm reads `bv_cap_`.
  - rust: `bv_cap_new`, `bv_cap_arm` (a thread-local note), `bv_cap`.
- rust, needed by the test: a lambda given to an instance held in a variable (a param, or bound
  by an `if`) is written down a level (`bv_fn_down`), as for one held by name; on `main` it
  went as the instance's own and `callA` replied `ex: error`, with no capture involved.
- `lambda_value.test.js`: the two capturing closures replied are `#<:lamCaptures:g:1>`,
  `#<:lamWritten:@0:1>`.
- Test `__tests__/functions/closures_per_construction.test.js`, every target.
- Filed: `when-a-closure-construction-s-captures-are-dropped` (the decision's follow-up) and
  `an-overload-s-clauses-from-one-site-share-their-captures` (To Do).
- Two branches change `#_downArgs` (`a-class-s-function-value-given-to-an-instance-it-doesn-t-hold-errors`,
  `erlang-a-function-value-from-further-up-relayed-to-an-actor-not-held-errors`, both in
  Review): the one landing after this takes `_bv_arm(arms, at)` where it reads `arms[at]`.

### Probed

Run on js, erlang and rust. `main` is origin/main 165220cf9.

| shape | main js / erlang | main rust | branch js / erlang / rust |
|---|---|---|---|
| a named local function, kept by `la`, then the site makes another for `lb` (the ticket's) | `callA` `2` | `2` | `1`, `callB` `2` |
| an inline lambda, given to an instance bound by an `if` | `callA` `40` (expect `30`) | `ex: error` | `105`, `106` |
| an inline lambda in a private function, given each instance | not run | not run | `30`, `40` |
| no capture, a lambda given to an instance held in a param or bound by an `if` | right | `ex: error` | right |
| a closure made in an instance (`M`), kept by the file's `la` | not run | not run | js `ex: error` (`a-class-s-function-value-…-doesn-t-hold-errors`'s case, in Review); erlang, rust right |
| replied out (`@out`), twice, each address called back from outside | not run | not run | `11`, `12` |
| an overload that captures, kept by `la` then `lb` | not run | not run | `21`, expect `11`, every target: filed |
| `closure_address`, `closure_captures`, `closure_subscribe_interop`, `lambda_captures_per_call`, `lambda_value` | | | pass, every target |

Not probed: a closure that captures, subscribed to (`$sub` at its address).

## Sent back from review (2026-12-20)

The ticket's bug is fixed on every target (`make!(1,0)`, `make!(2,1)`: `callA` 1, `callB` 2).
Three faults:

1. **Regression: any `<site>:<digits>` is answered.** `_bv_arm`/`_bv_cap_key` (js), `bv_cap_arm_`
   (erlang), `bv_cap_arm` (rust) map any numeric suffix to the site's arm.

   ```brevity
   @nc = (y Integer) -> {
     g = (x Integer) -> x + 1
     return &g
   }
   ```

   | request | main | branch |
   |---|---|---|
   | `:nc:g:5` (a site capturing nothing) | unhandled (js, erlang) | 2 |
   | `:recur:g:99` (never made) | unhandled, all | another construction's captures (js 8, erlang 7, rust 8) |
   | `:recur:g` (a capturing site's bare path, no value's address now) | 8 | answers (erlang 7) |

2. **js: a recursive capturing closure reads the last construction's captures.**

   ```brevity
   @recur = (n Integer) -> {
     g = (k Integer) -> {
       if (k == 0) { return n }
       return g(k - 1)
     }
     return &g
   }
   ```

   After `recur(7)`, `recur(8)`: a request to `:recur:g:1` with `g: 2` replies js 8; erlang, rust 7.
   The self-call goes by the site path with no `_cap`.

3. **erlang, rust: the construction note is never cleared.** `bv_cap_at_` / `BV_CAP_AT` outlive the
   call; their recursion is right only because the note is still set, and a later call with no id
   reads the last noted.

Steps:
1. Answer `<site>:<id>` only for a construction that exists, at a site that captures; anything
   else is refused as main does (a capturing site's bare path included). A test of each refusal.
2. A capturing closure's call to itself is its own construction's: a `recur` step in
   `closures_per_construction.test.js` (request `:…:1` after a second construction, the first's value).
3. Scope the erlang and rust note to the arm's call.

### Answered (2026-12-21)

1. **Only a construction that was made answers.** js `_bv_arm`/`_bv_cap_key` take the actor's
   constructions and its capturing sites; erlang's capturing sites leave `bv_lambda_arm_` for
   `bv_cap_site_`, and `bv_cap_arm_` answers only an id kept (`{bv_caps_, At}`); rust likewise
   (`bv_cap_site`), the made check by the actor that holds the state (`bv_made_arm`, at dispatch).
   An id never made, an id after a site capturing nothing, and a capturing site's own path are
   unhandled: a test of each.
2. **A closure's call to itself is its own construction's**, on every target: its value of itself
   is the construction running (js `_capAt`, erlang `bv_cap_self_`, rust the taken note). Test:
   `recur(7)`, `recur(8)`; `:recur:g:1` with `g: 2` replies `7`, `:recur:g:2` with `g: 0` `8`.
3. **The note is scoped to the arm:** erlang `bv_cap_note_()` and rust `bv_cap_note()` take it as
   the arm starts; captures and the self value read the taken note.

Also fixed, needed by the test: rust tagged no reply of a lambda with guarded returns
(`if … { return … }` then `return …`), on `main` too; tagged as a plain return's is.

Rebased onto `main` (af01473c2): conflicts in js `classes.js` (`#_aside` beside `#_caps`;
`#_downArgs`'s `as`/`shed` kept, its lookups through `_bv_arm`) and rust `expressions.js` (`refs`
kept beside the construction). Both sides kept.

Filed: `a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes`
(Exterminate).

### Probed (2026-12-21)

`main` af01473c2, the branch, js / erlang / rust.

| shape | main | branch |
|---|---|---|
| `:nc:g:5`, a number after a site capturing nothing | js, erlang unhandled (the review's); rust not run | unhandled, all |
| `:recur:g:99`, never made | unhandled, all | unhandled, all |
| `:recur:g`, a capturing site's own path | 8 (last made) | unhandled, all |
| `:recur:g:1` after `recur(8)`, `g: 2` (the recursion) | n/a (no ids) | 7, all |
| a non-capturing recursive closure at its address, `g: 2` / `g: 0` | js, erlang tagged; rust no `ty` | tagged, all |
| a capturing recursive closure called in the function that made it (`rl`) | not run | 9, all |
| a class's function replying a capturing closure, called by the file (`useC`) | not run | 6, all |
| a capturing closure called twice in its maker (`twice`) | not run | 20, all |
| `$sub` to a capturing closure that reads a cell, then the cell written | first answer, no replay | first answer 101, no replay: filed |
| every test file (the worktree's path matched the pattern) |  | 39984 pass, js / erlang / rust / browser |

## Blocked

Parked from Review (the user, 2026-12-22): it waits on the inventory of the decisions each codegen
makes instead of emitting (the retrospective of 2026-12-22: decision 6 of
`notes/typed-tree-2026-12-09.md`, "codegen reads `ty` and never infers", held only as "no
`inferType`").

The branch decides the same things at compile time three times, once per codegen: which sites
capture, a construction's address with its id, which captures each construction keeps (js
`#_capNew`/`_bv_arm`/`_bv_cap_key`, erlang `bv_cap_new_`/`bv_cap_arm_`/`bv_cap_site_`, rust
`bv_cap_new`/`bv_cap_arm`/`bv_made_arm`), and the js copy misses one of js's entry points: a closure
an instance hands to another actor, called by its root path, reads the last construction's captures
(js replies `7, 7`; expect `6, 7`, as erlang and rust do):

```brevity
K = () -> *{
  make = (n Integer) -> {
    g = () -> n + 1
    return &g
  }
  @hand! = (n Integer, slot Integer) -> {
    f = make(n)
    if (slot == 0) { la.keep!(f) } else { lb.keep!(f) }
  }
}
```

Next, once the inventory settles the form: the compile-time decisions lowered once in the front
end (a construction node carrying its site, its id and its capture list), each target emitting one
runtime primitive for it. The ticket's behaviour, its decision (2026-12-19) and its tests stand;
the review of 2026-12-22 found every other shape right on every target (the ticket's, two
constructions replied out and called back, the bare site and a never-made id unhandled, each
instance counting its own ids, a stale note after `$unsub` or a refused request).

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). Each construction keeps its own captures on js, erlang and rust: the ticket's program replies `1` then `2`; a construction calling itself, an id never made, and the last review's `hand!` (`6`, `7`) are right too. Tests: `__tests__/functions/closures_per_construction.test.js`. This ticket's own branch was not landed.
