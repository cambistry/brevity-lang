import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// A Text crosses to the page's services and back as the wire carries it, escaped (`\` as `\\`,
// `#<` as `\#<`): each service reads its Text args unescaped and replies its Text escaped, so a
// backslash and a `#<` arrive whole either way. The page's own addresses (an element's) reply as
// addresses, a Text reading `#<…>` as Text.
const html = `
  <html>
  <head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/texts.bv"></script>
  </head>
  <body></body>
  </html>
`;

const texts = String.raw`use document
use :eval = JS
use :p = HTML
body = document.body()
@code = {
  n Text = eval("'a\\\\b'.length")
  return n
}
@backslashes = {
  t Text = eval("'a' + String.fromCharCode(92, 92) + 'b'")
  return Text.size(t), t
}
@address = {
  t Text = eval("'a#<x>'")
  return Text.size(t), t
}
@data! = {
  e = <p id="d"></p>
  body.append!(e)
  d = e.dataset()
  d.put!(key: "k", value: "a\\b")
  t Text | null = d.get("k")
  return t
}
@content! = {
  e = <p id="c"></p>
  body.append!(e)
  e.text_content <- "a\\b#<x>"
  t Text = e.text_content()
  return Text.size(t), t
}
`;

const sources = { '/texts.bv': texts };
const settle = (page) => page.evaluate(() => new Promise(r => setTimeout(r, 100)));

describe('browser services — Text whole both ways', () => {
  it("the JS grant runs its code unescaped: a JS literal's backslash is one", async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/texts');
    await actor.sendAsync({ id: '1', op: 'code' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([{ id: '1', re: '3', ty: 'Text', fr: '/texts', to: '__connect_/texts' }]);
  });

  it('the JS grant replies its Text escaped: two backslashes, and a `#<`, arrive whole', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/texts');
    await actor.sendAsync({ id: '1', op: 'backslashes' });
    await actor.sendAsync({ id: '2', op: 'address' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([
      { id: '1', re: [4, 'a\\\\\\\\b'], ty: ['Integer', 'Text'], fr: '/texts', to: '__connect_/texts' },
      { id: '2', re: [5, 'a\\#<x>'], ty: ['Integer', 'Text'], fr: '/texts', to: '__connect_/texts' },
    ]);
  });

  it("an element's text_content is written and read back whole", async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/texts');
    await actor.sendAsync({ id: '1', op: 'content!' });
    await settle(page);
    await page.drain();
    expect(await page.evaluate(() => document.getElementById('c').textContent)).toBe('a\\b#<x>');
    expect(actor.posts).toEqual([
      { id: '1', re: [7, 'a\\\\b\\#<x>'], ty: ['Integer', 'Text'], fr: '/texts', to: '__connect_/texts' },
    ]);
  });

  it("a dataset's value is written and read back whole", async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/texts');
    await actor.sendAsync({ id: '1', op: 'data!' });
    await settle(page);
    await page.drain();
    expect(await page.evaluate(() => document.getElementById('d').dataset.k)).toBe('a\\b');
    expect(actor.posts).toEqual([{ id: '1', re: 'a\\\\b', ty: 'Text', fr: '/texts', to: '__connect_/texts' }]);
  });
});
