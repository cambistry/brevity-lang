---
created: 2026-11-30
---
# Design: what a remote caller sends for a param typed as a class

From `remaining-gaps-in-a-a-a-as-separate-names` ("Actors from remote callers").

Today: a param typed with a class of the file (`@f = (b @Box) { … }`) takes an actor of that
class from the same process. A caller in another file has an actor's address, `#<main:Box:1>`,
and no defined tag that the param's check accepts.

Expect: not decided.

Decide: what a remote caller sends for such a param (the address, tagged with the class's
address, `:Box`, as a reply names it?), and whether the param then holds that address as an
actor of the class; or that such a param can't be called from outside, as a clear error. Then
build it on js, rust and erlang.
