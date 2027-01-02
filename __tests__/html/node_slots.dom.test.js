import { compileSource } from '../helpers.js';
import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';
import { domDocument as HTML_MANIFEST } from '../../src/codegen/browser/runtime.js';

// An element's content by its children slot's type (notes/element-content-by-type-2026-12-27.md).
// A mixed element's is nodes: `{ expr }` a node slot, a Text, an element or a List of them, made
// where the element is unless it reads a cell, then followed live, its nodes replaced whole. A
// text-only element's (<style>) is one Text: a hole that reads a cell makes the whole text live.

const html = `<html><head>
  <script type="module" src="/src/codegen/browser/brevity.js"></script>
  <script type="text/brevity" src="/slots.bv"></script>
  </head><body></body></html>`;

const slots = `use document
use :ul, :li, :p, :strong, :style = HTML
lines *List[Text] = ["one", "two"]
colour *Text = "red"
body = document.body()
show = (xs List[Text]) -> <ul id="fixed">{ over(xs) (x Text) -> <li>{ x }</li> }</ul>
body.append!(show(["a", "b", "c"]))
body.append!(<ul id="live">{ over(lines) (x Text) -> <li>#{x}</li> }</ul>)
body.append!(<p id="mixed">x { <strong>bold</strong> } y \\{ z } { "text" }</p>)
body.append!(<style id="css">p { color: {{ colour }}; }</style>)
clicks *Integer = 0
body.append!(<ul id="clicked" onclick={ clicks <- clicks + 1 }>{ over(["c1", "c2"]) (x Text) -> <li id="#{x}">{ x }</li> }</ul>)
body.append!(<p id="clicks">{{ clicks }}</p>)
@set! = (xs List[Text], c Text) -> {
  lines <- xs
  colour <- c
}
`;

const inner = (page, id) => page.evaluate((i) => document.getElementById(i).innerHTML, id);

describe('HTML node slots and text-only content in a page', () => {
  it('a List made in a function goes in as its items', async () => {
    const page = await loadPage(html, { sources: { '/slots.bv': slots } });
    expect(await inner(page, 'fixed')).toBe('<li>a</li><li>b</li><li>c</li>');
  });

  it('an element and a Text in slots, beside text with an escaped brace', async () => {
    const page = await loadPage(html, { sources: { '/slots.bv': slots } });
    expect(await inner(page, 'mixed')).toBe('x <strong>bold</strong> y { z } text');
  });

  it('a slot that reads a cell follows it, its nodes replaced whole', async () => {
    const page = await loadPage(html, { sources: { '/slots.bv': slots } });
    expect(await inner(page, 'live')).toBe('<li>one</li><li>two</li>');
    const actor = await page.connectActor('/slots');
    await actor.sendAsync({ id: '1', op: { 'set!': [['three', 'four', 'five'], 'blue'] }, ty: [['%t', 'List', ['Text', 'Text', 'Text']], 'Text'] });
    expect(await inner(page, 'live')).toBe('<li>three</li><li>four</li><li>five</li>');
    await actor.sendAsync({ id: '2', op: { 'set!': [['six', 'seven'], 'green'] }, ty: [['%t', 'List', ['Text', 'Text']], 'Text'] });
    expect(await inner(page, 'live')).toBe('<li>six</li><li>seven</li>');
  });

  it('a handler beside a slot whose List a lambda makes: each its own', async () => {
    const page = await loadPage(html, { sources: { '/slots.bv': slots } });
    expect(await inner(page, 'clicked')).toBe('<li id="c1">c1</li><li id="c2">c2</li>');
    await page.evaluate(() => document.getElementById('c2').click());
    await new Promise(r => setTimeout(r, 100));
    expect(await inner(page, 'clicks')).toBe('1');
  });

  it('a text-only element\'s live text is replaced whole', async () => {
    const page = await loadPage(html, { sources: { '/slots.bv': slots } });
    expect(await inner(page, 'css')).toBe('p { color: red; }');
    const actor = await page.connectActor('/slots');
    await actor.sendAsync({ id: '1', op: { 'set!': [['x', 'y'], 'blue'] }, ty: [['%t', 'List', ['Text', 'Text']], 'Text'] });
    expect(await inner(page, 'css')).toBe('p { color: blue; }');
  });
});

const compileWithHTML = (src) => compileSource(src, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] });

describe('HTML node slots — compile', () => {
  it('an element in `{{ }}` is refused: `{{ }}` is text', () => {
    expect(() => compileWithHTML(`
      use :div, :span = HTML
      #badge = () -> <span>new</span>
      @t = () -> <div>[{{ #badge() }}]</div>
    `)).toThrow(/'\{\{ \}\}' is text, and this one's value is 'HTML:span'/);
  });

  it('a List in `{{ }}` is refused', () => {
    expect(() => compileWithHTML(`
      use :div = HTML
      xs *List[Text] = ["a"]
      @t = () -> <div>{{ xs }}</div>
    `)).toThrow(/'\{\{ \}\}' is text, and this one's value is 'List\[Text\]'/);
  });

  it('a value that is no node is refused in a slot: it goes in as text', () => {
    expect(() => compileWithHTML(`
      use :div = HTML
      @t = (k Integer) -> <div>{ k }</div>
    `)).toThrow(/<div>'s children are 'Text \| HTML:Element', and a slot's value here is 'Integer'/);
  });

  it('a text-only element\'s live text reads only its actor\'s state', () => {
    expect(() => compileWithHTML(`
      use :style = HTML
      c *Text = "red"
      @t = (w Text) -> <style>a { color: {{ c }}; width: #{w} }</style>
    `)).toThrow(/<style>'s content is one Text with a '\{\{ \}\}' that reads a cell, remade whole as it changes, and it reads 'w'/);
  });

  it('a `#{ }` of a cell in a text-only element\'s live text is refused', () => {
    expect(() => compileWithHTML(`
      use :style = HTML
      c *Text = "red"
      w *Text = "1px"
      @t = () -> <style>a { color: {{ c }}; width: #{w} }</style>
    `)).toThrow(/a '#\{ \}' of a cell there would be read again with each change/);
  });

  it('an unterminated `{` in a mixed element is a compile error', () => {
    expect(() => compileWithHTML(`
      use :p = HTML
      @t = () -> <p>a { b</p>
    `)).toThrow(/Unterminated '\{' in <p> content/);
  });
});

describe('HTML handlers and holes — numbered by their place', () => {
  it('a handler with a hole in a child element compiles', () => {
    expect(() => compileWithHTML(`
      use :div, :p = HTML
      n *Integer = 0
      el = <div onscroll={ n <- n + 1 }><p>{{ n }}</p></div>
    `)).not.toThrow();
  });
});

// A slot's value of a union (`Text | Element`) is whichever arm it is: an element goes in as
// itself, a Text as its text.
describe('HTML node slots of a union', () => {
  const page = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/either.bv"></script>
    </head><body></body></html>`;
  const either = `use document
use :Element, :a, :span, :div = HTML
f = (v Text) : Text | Element -> if (Text.starts_with(v, "h")) <a href="#{v}">#{v}</a> else v
body = document.body()
body.append!(<div id="one"><span>{ f("hi") }</span></div>)
body.append!(<div id="each">{ over(["hi", "xi"]) (s Text) -> <span>{ f(s) }</span> }</div>)
`;

  it('an element the one value, and a Text and an element each in its slot', async () => {
    const p = await loadPage(page, { sources: { '/either.bv': either } });
    expect(await inner(p, 'one')).toBe('<span><a href="hi">hi</a></span>');
    expect(await inner(p, 'each')).toBe('<span><a href="hi">hi</a></span><span>xi</span>');
  });
});
