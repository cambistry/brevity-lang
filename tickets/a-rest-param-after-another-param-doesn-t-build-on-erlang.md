---
created: 2026-12-15
---
# A rest param after another param doesn't build on erlang

A regression, found rechecking `a-rest-param-after-another-param` on `main` (7be6f761),
2026-12-15. Erlang replied before; now erlc refuses the module ("variable 'S_pos' is unbound",
"variable 'Xs' is unbound"). js replies `ex error` and rust `ex unhandled`, that ticket's own bug.

```brevity
@guarded = (n Integer, ...xs) -> {
  if n > 0 { return xs }
  return 0
}
```

Want: it builds on erlang again, and replies as `a-rest-param-after-another-param` wants once that
is done. Likely changed by the one typing pass (0921876c). A runtime test on every target.

## Blocked

Waits on `a-rest-param-replied-whole` (Queued), which must land first. Its "Sent back from
review" item 1 is this ticket's fix.

On `main` 2bfac507 the handler binds the rest as `{Xs_pos, Xs_named}` (after the params before
it: `lists:nthtail(1, S_pos)`; the "`S_pos` is unbound" of 2026-12-15 is gone) and reads it as
`Xs`, which nothing binds. That happens in the guard (`true -> {ok, Xs, bv_object_ty_(Xs)}`) and
in a tail (`(n Integer, ...xs) -> xs`: `Re = Xs`) alike. That is the defect
`a-rest-param-replied-whole` names: "erlang binds no variable for it", item 1, "a rest param read
as a value is its args' tuple on every target … on erlang a variable bound from
`{Xs_pos, Xs_named}`". Fixing it here would stack that ticket in this tree.

What this ticket's reply should be also waits on `a-rest-param-after-another-param` (To Do): does
a rest after another param hold the args whole, or those after the params? erlang takes those
after.

Next, once replied-whole lands: rebase, check `guarded` builds on erlang, and a runtime test on
every target for `n <= 0` (replies `0`, whatever the rest holds), plus the `n > 0` case once
the other ticket settles it. Nothing done on the branch yet.
