---
created: 2026-12-06
---
# What a write to a part, or to another actor's cell, evaluates to

`a-bind-evaluates-to-its-left-hand-side` settled that `c <- n` evaluates to `&c`, the container
it set. Where that left a choice, it took defaults (`notes/what-a-bind-evaluates-to-2026-12-06.md`,
"Defaults taken"). Each is the user's to confirm or change:

1. **A part or an index** (`c.a <- v`, `c[k] <- v`, `c.a!(…)`, a File or Dir update): `&c`, the
   root cell. The alternative is an address of the part (`#<:~c.a>`, `#<:~c:[k]>`), which needs
   the wire to carry part addresses.
2. **Another actor's cell** (a class writing its enclosing actor's cell, `class::base`, the
   enclosing actor's name): nothing, since the cell's address is relative to that actor. The
   alternative is the address as the writer's actor would name it (an outer path), and the same
   for a call of another actor's function that replies such an address, by name or on a value
   that holds the actor (`c.f!(…)`).
3. **No address to give:** a granted `*` param, `self[k]`, a Dir held in no cell: nothing. The
   alternative is the value written.
4. **A `use!` declaration** (`use! X = "./x"`) at a writer's end: nothing. The alternative is
   `X`, the actor's address, as for a bind.
5. **A redeclared base cell:** its address shows the layer's hidden name
   (`#<:U:1:~total__base__P_T>`). Should it go out under the name the code wrote?
