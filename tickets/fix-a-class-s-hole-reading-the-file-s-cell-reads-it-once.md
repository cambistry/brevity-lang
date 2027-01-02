---
created: 2026-12-31
branch: t/fix-a-class-s-hole-reading-the-file-s-cell-reads-it-once
---
# Fix: a class's hole reading the file's cell reads it once

Found building the web board's cards (notes/web-board-rewrite-2026-12-31.md).

Problem:

```brevity
use document
use :span = HTML

query *Text = ""

Row = (name: Text) -> *{
  view = <span>{{ name }}/{{ query }}</span>
  @view = () -> view
}

r = Row(name: "one")
document.body().append!(r.view())
@find! = (q Text) -> { query <- q }
```

compiles and shows `one/`. After `find!("tw")` it still shows `one/`. The hole reads the file's `query` with one `$get` (`#outerRead("~query", 1)` on js) and never hears a write. A hole reads only its actor's state (notes/live-text-holes-2026-12-05.md), and here it reads the enclosing actor's without being refused or made live.

Expect: a hole in a class that reads a cell of an actor enclosing it replays on that cell's writes, as one reading its own cell does: the read is a `$sub` to the enclosing cell, on every target. Its first reply is the value now.

## Done

- **Lowered once, in the front end** (`src/extract_passes.js`, `subscribeEnclosingHoleReads`, after the holes are lifted): a class's hole or live string that reads a `*` cell of an actor enclosing it (the file's, or an enclosing class's, nearest first) reads a cell of the class's own instead, `outerN__`. The class sets that cell as it starts (the read of the enclosing cell's value now, as any outer read) and keeps it by a `sub` to the enclosing cell. So the hole replays as on any cell of its actor's, with no codegen of its own. This is the form a class would write by hand (`seen *Text = query; sub query, (v Text) -> { seen <- v }`).
  - A class's own names, inherited ones included, shadow the enclosing actor's. A constant or a param is read as it is, since neither changes.
  - One kept cell serves every hole of the class that reads the same enclosing cell.
- **Erlang, a gap the hand-written form shows too:** a write in a class's body (a `sub`'s callback) didn't answer the class's functions that read the cell, so a hole on it never replayed. The class's init was emitted with the file actor's table of those functions. `childRefCapturedBy` (`src/codegen/erlang/program.js`) now gives both the class's dispatch and its init the class's own table. js and rust had no such gap.
- **Tests:**
  - `__tests__/xml/class_hole_enclosing_cell.test.js` (js, erlang, rust, browser: 16 pass) covers:
    - the file's write;
    - a live string the class binds, on the file's cell and on its public cell;
    - a class inside a class, on the enclosing class's write and on the file's;
    - a class's own cell of the name, which doesn't move.

    On `main`, js fails the first three.
  - `__tests__/front/xml/class_hole_enclosing_cell.front.test.js`: the hole replays on the kept cell, the class subscribes to the file's `query`, and a constant and a shadowing own cell are left alone.
  - Front: 6051 pass. js: 5140 pass.
- **Erlang timing:** a class waiting on its element's `$new` reply handles the `sub`'s update once the reply comes. So the test answers each `$new`, as a host does.

### Probed (js and erlang; a host answering `$new`, `$sub` to the query hole, then the file's `find!("tw")`)

| form | main | branch |
|---|---|---|
| the ticket's `{{ name }}/{{ query }}` in `Row` | `""`, and no replay on `find!` | `""`, then `"tw"` |
| the hand-written `sub query` into `seen`, a hole on `seen` (erlang) | `""`, and no replay | `""`, then `"tw"` |
| `Inner` in `Outer` reading `Outer`'s `mid` and the file's `query` | read once | replays on each |
| `Shadow`'s own `query` | `"own"` | `"own"`, unmoved by `find!` |

## Sent back from review (2027-01-02)

`subscribeEnclosingHoleReads` rewrites every Identifier/RefRead in a hole's body whose name isn't the class's own, lambdas included, so a lambda's param in the hole that shares a name with a file cell reads the cell. With `Scene`'s document `node: [{ args: ['Anything'], re: [':node'], writes: false }]`:
```brevity
use :node = "Scene"
query *Text = ""
Lam = () -> *{
  @view = () -> <node>{{ List.join(List.map(["a"], (query Text) -> query), ",") }}</node>
}
m = Lam()
@lam. = { el = m.view() }
@find. = (q Text) -> { query <- q }
```
After `lam.`, the `$new` answered and `$sub` to `:~Lam:1:view:@0`:
```
main, js and erlang:   ← { re: 'a' }
branch, js and erlang: ← { re: '' }, then ← { re: 'tw' } on { find.: 'tw' }
```

Before readying again:
1. The rewrite leaves alone every name bound inside the hole (a lambda's params, any binder in it).
2. A test of the program above, on every target.
