---
created: 2026-12-10
---
# A handler's reply and a call's result should hold one value bare

Follow-up of `a-one-slot-tuple-is-its-value-inside-each-runtime` (2026-12-10, the user's split).
That ticket makes every message hold a one-slot tuple as its value, inside each runtime as on the
wire.

Today: inside generated code, two things still hold a reply as a list, built into a message or read
out of one by its tag:
- a handler's reply: `re = [v]; _ty_re = [t]` (js `classes.js`, rust `handlers.js`: about 34
  `re = Some(Value::Array(vec![…]))` sites);
- a call's result: `(await this.#send(…))[0]`, `BvObject.pack(…)`, `.one()` (rust about 40
  consumers), and a pending reply unpacked to a list (`_bv_re_of`).

Expect (notes/opre-one-slot-inside-2026-12-10.md, "not a runtime's dispatch or reply", read
strictly): a handler of one value sets it bare with its lone tag, and a call of one value is that
value; a call of several is its tuple. In-process callers carry tags, so a List of one is never
taken for a tuple.

Today: erlang holds both in one form already (that ticket's port): a handler returns `{ok, Re, Ty}`
in wire form, a call carries its arg with its tag (`{bv_varg, V, T}`), a reply between processes
`{bv_re, Re, Ty}`. Js and rust are left.
