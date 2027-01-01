---
created: 2027-01-01
children: the-type-forms-take-the-equals-prefix, the-front-end-gives-each-value-its-wire-head, the-tests-and-fixtures-write-heads-not-ty, js-writes-and-reads-a-value-s-head, erlang-writes-and-reads-a-value-s-head, rust-writes-and-reads-a-value-s-head
assigned: christohersmbp3
branch: t/wire-values-carry-their-types-in-their-heads
---
# Wire values should carry their types in their heads, with no `ty`

Today: a message carries its values' types in a `ty` field beside `op` or `re`
(`re: [2, 3], ty: ':Point'`, `op: { mash: [3, 4, { label: 'hi' }] }, ty: ['Integer', 'Integer', { label: 'Text' }]`),
and type forms lead with `%` (`%t`, `%or`, `%opt`, `%f`).

Expect: `notes/wire-values-carry-their-heads-2027-01-01.md`, on every target. Square brackets are a type frame: a tuple of two or more is headed
`"="` (`["=", 1, 2]`), every other array by its type (`["List", 1, 2, 3]`, `[":Point", 2, 3]`), a
reference by its type (`[":~Box", "#<:~Box:1>"]`), a function value by its `=f` form; scalars bare;
type forms led by `=`; `ty` gone. Chains and the empty op are not in this pass: construction stays
`{ "$new": … }`.

Bears on `notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md`: inside one runtime a message
carries values as held, with no wire form, so heads are written and read only where a message crosses
the wire. Whichever lands first, the other keeps to it.

Worked with `/parent`: the children on this ticket's one branch, in order, landed together. The suite is red
between the tests' rewrite and the last runtime: each child's commit says which targets its port leaves.

Outside the repo: Tensile reads Wire, and breaks on the switch.
