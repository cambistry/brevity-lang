---
created: 2026-12-06
---
# Decide: whether an untagged call should be split by the receiver's own params

From review of `an-object-cell-or-param-destructures-on-erlang-and-rust` (accepted 2026-12-06).

Today: a call that arrives without `ty` tags is split into positional and named values by the
receiving function's declared params: if it takes named params, a trailing map is read as the named
part (erlang `bv_object_args` → `bv_object_shaped`, on `main` before that ticket; rust
`BvObject::shaped`, added by it). So the same values read differently by who receives them: a
trailing positional Object, sent untagged to a function with named params, is taken as its named
part.

`an-object-is-unpacked-by-its-shape-or-ty` (2026-12-02) ruled out a receiver guessing a value's
layout. This is narrower (the receiver's declaration, not a destructure's pattern), and may be
fine where untagged calls are only ever this program's own.

Expect: not decided.

Decide: where does an untagged call still arrive (own calls, tests, other hosts)? Make every
sender tag, and refuse or read untagged values as positional; or keep the fallback and say why
in `notes/object-model-2026-12-02.md`.

## Also (2026-12-06)

From review of `an-object-in-an-arg-goes-out-as-its-in-memory-form-on-js` (accepted).

Problem: an Object arg goes out tagged by its shape only when it's a plain name. One written in
place, `Sink.take(o: (1, k: 3))`, still goes out tagged `Object`, so its receiver can't split it by
its tag.

Expect: it's tagged by its shape too.
