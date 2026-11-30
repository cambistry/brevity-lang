---
created: 2026-11-29
---
# Redesign: optional params

Proposal: there are no optional params in declarations, only default values.

In service docs, a field with a default is marked optional.

In BV types, optional fields or ranges of fields are bracketed fully:

(Integer, [Integer, Integer]) -> ()
(req: Boolean, [opt: Text]) -> ()

If there are both optional positional and optional named fields, these are preferentially grouped separately:

(Text, [Text], x: Integer, [y: Boolean]) -> ()
