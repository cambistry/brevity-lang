import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// A type a dependency's document declares is that document's (src/type_names.js): `Element` is
// `HTML:Element`, and an `li` is one, so a bind of it holds the `li` an element's function
// constructs, and `append!` takes it.

const html = `<html><head>
  <script type="module" src="/src/codegen/browser/brevity.js"></script>
  <script type="text/brevity" src="/bind.bv"></script>
  </head><body></body></html>`;

const bind = `use document
use :ul, :li = HTML
body = document.body()
list = <ul id="list"></ul>
body.append!(list)
go! = (t Text) -> {
  c Element = li(children: [t])
  list.append!(c)
}
go!("a")
go!("b")
`;

describe('an element bound as an Element in a page', () => {
  it('is held, and appended', async () => {
    const page = await loadPage(html, { sources: { '/bind.bv': bind } });
    expect(await page.evaluate(() => document.getElementById('list').innerHTML)).toBe('<li>a</li><li>b</li>');
  });
});
