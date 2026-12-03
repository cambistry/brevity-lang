---
created: 2026-12-02
---
# Fix: a typed value's Text fields arrive escaped (js)

Since `895e5f05` (generics and anonymous shapes in the tagged forms). Seen on the bv board:
selecting the first card in Done pushes the column headers off the top. The Done ticket titled
``Comments should be `\`, `\\ … \\` and fences only`` is drawn with every backslash doubled,
after the view fitted the line to its width, so the line is 2 characters wider than the
terminal, which wraps it and scrolls the screen by one. `--print` is right. At `895e5f05~1` the
line fits.

The path (js), tickets' `@all` to the view's `ts List[Tickets::Ticket] = Tickets.all`:
- Out: `re = [_List.toArray(all).map(_e => _bv_to_wire(_e))]`, each Ticket's Text fields escaped
  (`\` as `\\`, `#<` as `\#<`), reply tagged `[["%t","List",[":Ticket"]]]`.
- In: `_bv_text_map` (`src/codegen/javascript/runtime/wire.js`) maps the List to its elements, but
  an element tagged `":Ticket"` is neither `Text` nor an object tag, so it comes back as it was:
  the fields stay escaped. `_bvAs(…, {"l":{"t":"/model/tickets:Ticket","f":[["title","Text",…]…]}})`
  then checks them, unescaped by nothing.
- The view's paint sends the title escaped again (`#fire` escapes its Text args); the Terminal
  host unescapes once; the terminal shows `\\` for `\`.

Expected: a typed value's Text fields arrive as they were sent, on every target, by the field
types the receiver knows (the `_bvAs` shape, the service doc) or the value's own tag. A test: a
typed value with a Text field holding `\` and `#<`, sent between two actors, in a List and alone,
compared exactly. Check erlang and rust too.

Find: what `_bv_text_map` did with the reply's tag before `895e5f05` (the old form carried the
fields: `{"l":{"t":…,"f":[…]}}`); and whether unescaping belongs in `_bv_text_map` (resolving a
named tag to its fields) or in `_bvAs`, which has the fields.

Repro, the board's view: `.scratch/done-repro.mjs` in the main checkout (a stand-in terminal; it
jumps to Done's first card and reports any line wider than the terminal).
