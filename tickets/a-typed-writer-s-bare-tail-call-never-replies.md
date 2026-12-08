---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-typed-writer-s-bare-tail-call-never-replies
---
# A typed `!` function's bare tail call never replies

Hit in `board-sync-wedges-on-an-autostash-conflict` (kanban/bv/model/sync.bv, `settle!`), on `main` (69b75daa): a function of the module, typed, whose body ends

```brevity
settle! = (stash Text) : Text -> {
  kept *List[Text] = []
  ...                       \ a repeat, an if with a git call
  List.join(kept, ", ")
}
```

ran every statement (git commands traced up to its last one) but its caller, `left Text = if (after != before) settle!(after) else ""`, never went on: the sync hung, and the board's model stayed held. With the tail bound and returned, it replies:

```brevity
  joined Text = List.join(kept, ", ")
  return joined
```

Not narrowed further: whether it's the local cell (`kept *List`) read in the tail, the tail after an `if` statement, or the `!` with a declared type. Check against `writes-are-one-way-and-waits-to-waits`, which changes how a typed `!` function's tail is settled (`settleDeclaredWriter`).

Expected: a bare tail expression replies as `return` of it does.
