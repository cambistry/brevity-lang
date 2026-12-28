# HTML / XML Surface

LLM orientation: this directory tests Brevity's HTML-like and XML-like surface forms in the browser target.

## Tested Areas

- Element parsing and tags.
- Attributes and attribute validation.
- Dependency-injection spread into element/browser contexts, and DI tag validation.
- Reactive elements.
- `onclick` handling.
- `<style>` sheets, per-tag manifest smoke tests, and native DOM events (`HTML::Event`). Text interpolation itself is tested in `xml/`.

## Test Files

Also tested here, each file by its first `describe`:

- [`attributes.dom.test.js`](attributes.dom.test.js): Q1: literal attr on real DOM element
- [`di_spread.dom.test.js`](di_spread.dom.test.js): DI spread operator — use ... = HTML
- [`di_validation.dom.test.js`](di_validation.dom.test.js): HTML DI validation — tag must be in destructure list
- [`element.dom.test.js`](element.dom.test.js): HTML element compile — happy path
- [`event.dom.test.js`](event.dom.test.js): HTML::Event — emitted on a real DOM event (browser)
- [`node_slots.dom.test.js`](node_slots.dom.test.js): HTML node slots and text-only content in a page
- [`onclick.dom.test.js`](onclick.dom.test.js): Q1: onclick wire encoding
- [`reactive_element.dom.test.js`](reactive_element.dom.test.js): Q1: reactive element wire encoding
- [`style.dom.test.js`](style.dom.test.js): <style> compile
- [`tag.dom.test.js`](tag.dom.test.js): HTML tag smoke — no-arg construction

## LLM Rules

- Treat this area as actively evolving.
- Prefer examples from `html/*.dom.test.js` and `xml/*.test.js`.
- Do not infer broad web-framework behavior from a single element test.
- Mention browser target constraints when describing runtime behavior.
