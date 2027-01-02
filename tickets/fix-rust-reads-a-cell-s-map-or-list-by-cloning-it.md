---
title: "Fix: rust reads a cell's Map or List by cloning it whole, even for its size"
after: fix-a-list-s-append-copies-the-whole-list
---
# Fix: rust reads a cell's Map or List by cloning it whole, even for its size

Problem: rust reads every cell as `self.state.get(k).cloned()`, so `Map.has?(c, k)`, `Map.size(c)` and `c[k]` copy the whole Map to read one thing from it, and a loop of such reads is quadratic. `fix-a-map-s-put-copies-the-whole-map` borrows instead for a cell written in place (its reads the front end marks `passing`, src/in_place_writes.js); every other cell's read still clones, a List cell's too.

```brevity
c *Map[Text, Integer] = { "a" => 1 }
@n = (items List[Text]) : Integer -> reduce(items, 0) (s Integer, i Text) -> if (Map.has?(c, i)) s + 1 else s
```

Expect: a read of a cell that keeps nothing of its value (a Map's or List's size, a test, a value under a key or at an index) borrows it, on rust, for every cell. The front end says which reads keep nothing, as it does for a cell written in place.
