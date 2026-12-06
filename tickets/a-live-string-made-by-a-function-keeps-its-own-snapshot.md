---
created: 2026-12-06
---
# A live string made by a function keeps its own snapshot

From review of `a-snapshot-of-a-changing-cell-in-a-live-string` (`2f4bb7d7`), accepted with this
fix.

A function whose value is a live string replies an address, not Text. Each call is a making:

- Its `#{ }` parts are read at that call and fixed for the life of that address.
- Its `{{ }}` parts stay live: a subscriber to the address hears each change of the cells they read.
- Two calls give two addresses, each with its own frozen parts. A later call never changes what an
  earlier address reads.
- Subscribing to the function itself (a `$sub` to `greet`) is another thing: each change runs the
  function again, so both kinds of part are read again.

```brevity
count *Integer = 1
greet = () -> "#{ count } then {{ count }}"
a = greet()        \ an address: "1 then 1"
count <- 2
b = greet()        \ another address: "2 then 2"
\ a subscriber to a hears "1 then 2"; to b, "2 then 2"
```

Today the frozen text is kept in one hidden `*Text` cell per place the string is written, which
each call rewrites, so `a` hears "2 then 2". That write also makes a plain-looking function change
state without `!`. Neither should remain: the frozen parts belong to the address made, and making
one writes no cell.

A string bound at the actor's level is made once, as the actor starts: behaviour unchanged
("x was 1, n 1" in `__tests__/core_types/live_text_snapshots.test.js`).

## Work

- Each making holds its frozen parts with its address (a hole per making, or a closure capturing
  them), on js, erlang and rust; the hidden cells go.
- Decide, and record in `notes/live-text-holes-2026-12-05.md`: how long a made address lives (when
  its holder and subscribers are gone), and what reaches a made address after that.
- A test that tells two callers' addresses apart: subscribe to each, change the cell, each hears
  its own frozen part. The current watcher test, whose two subscribers write one shared `seen`,
  can't.
