---
created: 2026-12-19
---
# A List of a function's several values is refused by its arity, not as a tuple

Follow-up of `rust-a-map-whose-lambda-s-value-is-a-tuple-bound-in-it-is-refused` (accepted
2026-12-19). That branch refuses a List built from a function's reply of several values, on
every target, in `checkListElements` (src/validate.js), resting on
`opre-op-args-bracketed-re-collapsed-2026-12-11.md`'s "A List's elements are values, never
tuples":

```brevity
@f = (cs List[Text]) -> List.map(cs, (c Text) -> (c, k: 2))
\ a List's elements are values, never a tuple
```

`notes/tuple-is-the-supertype-of-terms-2026-12-19.md` (the user) makes `Tuple` the supertype of
every term, so "never a tuple" is wrong as stated: `List.map(cs, (c Text) -> P(c, k: 2))`, a List
of a term, builds. A bare literal is no held value (only `Tuple(…)` builds one), so the refusal
stands; its reason is that an element is one value.

## Want

- The message names the arity: e.g. "'(c Text) -> (c, k: 2)' replies 2 values, and a List's
  element is one value", as the bind's arity error does ("'pair()' replies 2 values, and a bind
  takes one").
- The check's comment and the test's describe rest on the 2026-12-19 note.
- A test that a List of a term (`List.map(cs, (c Text) -> P(c, k: 2))`) builds and replies, every
  target.
- Not here: a named field written and not received (`t = (c, k: 2)`), `Tuple(…)`, and the note's
  open items.

## Blocked

Waits on `rust-a-map-whose-lambda-s-value-is-a-tuple-bound-in-it-is-refused` landing (Accepted,
not on `main`): it adds the `checkListElements` refusal of a List built from a function's several
values that this ticket rewords. The user chose (2026-12-19) to wait for it to land in Accepted's
order rather than move it up or build on its branch.

Done: nothing beyond the worktree (`.worktrees/<slug>`, `t/<slug>` from `origin/main`).
Next: once it lands, rebase onto `main` and do the Want list.
