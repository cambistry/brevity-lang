# Browser Target

LLM orientation: these tests cover the browser host/runtime behavior. They are not a separate language; they exercise Brevity actors compiled for a browser environment.

## Tested Areas

- Script and script-file loading.
- Closure-as-child/browser subscription behavior.
- DOM subscriptions to child actors.
- Factory-style end-to-end browser workflows.
- Nested templates.
- XML/text interpolation in browser-hosted output.
- `use JS::eval` as the grant for running JavaScript (`document` has no eval).
- `use HTTP`, the browser's service for reading a URL: `HTTP.get(url)` replies the body, later.
- `use Storage`, a Text kept by key in the page's localStorage for a later visit (`get`, `put!`, `remove!`; a full or blocked store an `ex`), and `use Clock`, its `every` heard as a subscription (an interval not above 0 an `ex`) (notes/storage-and-clock-are-page-services-2026-12-28.md).
- `use Markdown`, a text's HTML made safe to set as `inner_html`: `Markdown.html(text)` (notes/markdown-is-a-page-service-2026-12-31.md).
- A Text to and from the page's services whole, its `\` and `#<` kept: the JS grant's code and reply, an element's `text_content`, a dataset's value.
- The Brevity board (site/board/board.bv): its copy of the `kanban` branch, read once, kept by sha, and read again only where a commit changed it. A ticket's page (site/board/t.bv): its Markdown as elements.
- The global address boundary and the page router's bare `to`/`fr`/`ty` fields.

## Test Files

Also tested here, each file by its first `describe`:

- [`address_boundary.dom.test.js`](address_boundary.dom.test.js): global boundary
- [`board_page.dom.test.js`](board_page.dom.test.js): the Brevity board — its copy of the branch
- [`bare_address_fields.dom.test.js`](bare_address_fields.dom.test.js): the page router rejects bracketed address fields
- [`closure_child.dom.test.js`](closure_child.dom.test.js): template emission — structured children wire shape
- [`dom_subscribes_to_children.dom.test.js`](dom_subscribes_to_children.dom.test.js): HTML element — subscribes to address tokens in :children
- [`factory_end_to_end.dom.test.js`](factory_end_to_end.dom.test.js): factory end-to-end
- [`http.dom.test.js`](http.dom.test.js): browser HTTP — get
- [`js_eval.dom.test.js`](js_eval.dom.test.js): browser inline script — JS eval
- [`markdown.dom.test.js`](markdown.dom.test.js): browser Markdown — html
- [`nested_template.dom.test.js`](nested_template.dom.test.js): nested template — recursive HTML.X dispatch
- [`script.dom.test.js`](script.dom.test.js): browser inline script — test.get
- [`script_file.dom.test.js`](script_file.dom.test.js): browser external script — src attribute
- [`storage_and_clock.dom.test.js`](storage_and_clock.dom.test.js): browser Storage — get, put! and remove!; browser Clock — every
- [`service_text.dom.test.js`](service_text.dom.test.js): browser services — Text whole both ways
- [`ticket_page.dom.test.js`](ticket_page.dom.test.js): a ticket's page — its Markdown
- [`xml_text_interpolation.dom.test.js`](xml_text_interpolation.dom.test.js): XML text interpolation `#{expr}`

## LLM Rules

- Treat the browser target as host/runtime integration around compiled actors.
- Do not claim all DOM/platform APIs are complete.
- Keep examples close to existing tests before describing browser features as stable public syntax.
- For syntax-level element behavior, also inspect [HTML / XML Surface](../html/index.md).
