---
title: "A test should hold that two overlapping `put!`s keep both entries"
---
# A test should hold that two overlapping `put!`s keep both entries

Today: `fix-a-map-s-put-copies-the-whole-map` made an in-place write have its key and value first, then read the cell's Map, with nothing between that read and the cell's write. On js, two writes whose key waits (an own call) and whose waits overlap each keep their entry; on `main` before it, one was lost. Its review showed it by hand, with the two messages received in one turn; no test holds it.

```brevity
shas *Map[Text, Text] = {}
pathOf = (l Text) : Text -> l
@add! = (l Text) -> { shas.put!(pathOf(l), l) }
@shas = () -> shas
```
```
→ { id: '1', op: { 'add!': 'x' }, ty: 'Text', fr: 'c' }    (1 and 2 received together)
→ { id: '2', op: { 'add!': 'y' }, ty: 'Text', fr: 'c' }
→ { id: '3', op: 'shas', fr: 'c' }
← { id: '3', re: [['x', 'x'], ['y', 'y']], ty: ['%t', 'Map', [['Text', 'Text'], ['Text', 'Text']]], to: 'c' }
```

Expect: a test of this program, with the two writes received together on every target whose runner can (js's `sendTogether`; erlang's and rust's runners have none), replying both entries; the same for `remove!`.
