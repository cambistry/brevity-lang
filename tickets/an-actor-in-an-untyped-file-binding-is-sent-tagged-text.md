---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/a7add44bb16713e54b7072b4ee5e1929aa8185e2
---
# Fix: an actor held in an untyped file binding is sent tagged `Text` (js)

Found in `fix-js-a-file-body-s-local-goes-out-untyped`. In a browser actor:

```brevity
use document
use :div = HTML
el = <div id="t">x</div>
body = document.body()
@go! = { body.append!(el) }
```

`el`'s type is neither written nor inferred, so it is `Anything`, and a send of it is tagged
from its value: `_bvTyOf(this.#b_el, [])`. An element is an address string, so the tag is
`Text`, and the DOM appends text, not the element. The file's body sends it untagged
(that ticket leaves such a binding out of the body's type env), and so does a function's
untyped local; a function's send of the file binding is the case left.

Reading an `Anything` from its value is relied on (`squared = side ^ two` replies tagged
`Integer`), so the fix is in the tag of an address: an actor held as a value must not read
as `Text`, on js (and check erlang and rust), with a test.
