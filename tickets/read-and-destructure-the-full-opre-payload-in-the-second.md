---
created: 2026-12-14
---
# The second param list should be able to read and destructure the full opre payload

Today: only `from` (soon to be `fr`) is supported:

fn = (args)(:fr) {
  from Text? = fr
}

Expect: a function can extract the full, raw Opre payload, and destructure fields from it. With recent work around tuples, this should be achievable.

Note that op and re payloads do NOT themselves represent lists or maps. Everything is tuples. Likewise, ty is represented by nested tuples, and the types are simply strings.

Problem to settle first: this construction, as Opre has it today:

`op: [["value"], "fn"]`

is trouble for the same reason we have been struggling with it in Opre. In Brevity, a single-value tuple is (should not be) distinguishable from that value.

So this may entail revisiting this design decision in Opre, since it will/should not deserialize into a native BV term.

Decide: my immediate thought is to let these collapse in both BV and Opre, and, instead, use TY to declare the "Type" of an op. BUT. Then we have to annotate the type of ALL strings. Maybe.
