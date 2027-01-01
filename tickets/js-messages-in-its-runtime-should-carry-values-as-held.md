---
title: "js messages in its runtime should carry their values as held, encoded only at the edge"
after: js-should-hold-an-actor-in-its-runtime-by-reference
---
# js messages in its runtime should carry their values as held, encoded only at the edge

Today: a self-send tags its args, escapes their Text and has them unescaped and NFC'd at the arm; a send to another actor puts its args in wire form (`_bv_out_args`: Lists as arrays, Maps as sorted entries) and the receiver builds them back; every reply is tagged and walked by tag as it's received (`_bv_message_map`). The board's reload: 363,000 `_bv_scalar_map` calls, 18,600 List cells rebuilt.

Expect: as notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md, a message that doesn't leave the runtime carries its values as the program holds them: no tags computed, no walk, no Text escaped, nothing rebuilt. Tags and Wire fields are made only for a callee that reads them, and only those. A message leaving the runtime is encoded there, once.
