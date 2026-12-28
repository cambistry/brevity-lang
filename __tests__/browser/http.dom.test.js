import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// `HTTP`, a service of the browser as `HTML` is (notes/http-is-a-host-service-2026-12-27.md):
// `get` reads a URL and replies its body as Text once it's answered; a status not 2xx, or no
// response, is an `ex`. The URLs are ones the test page serves. A read answers later than a
// send's ticks, so each test waits, then drains what came back.
const html = `
  <html>
  <head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/reads.bv"></script>
  </head>
  <body></body>
  </html>
`;

const reads = `use document
use HTTP
use :p = HTML
one *Text = "…"
two *Text = "…"
body = document.body()
body.append!(<p id="one">{{ one }}</p>)
body.append!(<p id="two">{{ two }}</p>)
fillOne! = () -> { one <- HTTP.get("/one.txt") }
fillTwo! = () -> { two <- HTTP.get("/two.txt") }
fillOne!()
fillTwo!()
@load = (url Text) -> {
  t Text = HTTP.get(url)
  return t
}
@whole = (url Text) -> HTTP.get(url)
@size = (url Text) -> Text.size(HTTP.get(url))
`;

const sources = { '/reads.bv': reads, '/one.txt': 'first', '/two.txt': 'second', '/e1.txt': 'a\\#<x>', '/e2.txt': 'a\\\\b' };
const settle = (page) => page.evaluate(() => new Promise(r => setTimeout(r, 200)));

describe('browser HTTP — get', () => {
  it('reads two functions make at once each write a cell the page follows', async () => {
    const page = await loadPage(html, { sources });
    await settle(page);
    expect(await page.evaluate(() => [document.getElementById('one').textContent, document.getElementById('two').textContent]))
      .toEqual(['first', 'second']);
  });

  it('a handler replies the body it read: bound, and as its whole value; the body whole, its backslash and `#<` kept', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/reads');
    await actor.sendAsync({ id: '1', op: { load: '/one.txt' }, ty: 'Text' });
    await actor.sendAsync({ id: '2', op: { whole: '/two.txt' }, ty: 'Text' });
    await actor.sendAsync({ id: '3', op: { load: '/e1.txt' }, ty: 'Text' });
    await actor.sendAsync({ id: '3a', op: { size: '/e1.txt' }, ty: 'Text' });
    await actor.sendAsync({ id: '3b', op: { size: '/e2.txt' }, ty: 'Text' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual(expect.arrayContaining([
      { id: '1', re: 'first', ty: 'Text', fr: '/reads', to: '__connect_/reads' },
      { id: '2', re: 'second', ty: 'Text', fr: '/reads', to: '__connect_/reads' },
      { id: '3', re: 'a\\\\\\#<x>', ty: 'Text', fr: '/reads', to: '__connect_/reads' },
      { id: '3a', re: 6, ty: 'Integer', fr: '/reads', to: '__connect_/reads' },
      { id: '3b', re: 4, ty: 'Integer', fr: '/reads', to: '__connect_/reads' },
    ]));
    expect(actor.posts).toHaveLength(5);
  });

  it('a read that fails fails the handler that made it', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/reads');
    await actor.sendAsync({ id: '4', op: { load: '/missing.txt' }, ty: 'Text' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([{ id: '4', ex: { load: 'error' }, fr: '/reads', to: '__connect_/reads' }]);
  });

  it('get to HTTP replies the body; a status not 2xx, an ex naming it; no response, an ex; an op not get, unhandled', async () => {
    const page = await loadPage(html, { sources });
    const replies = [];
    await page.register('t', msg => replies.push(msg));
    await page.send({ id: '5', op: { get: '/two.txt' }, ty: 'Text', fr: 't', to: 'HTTP' });
    await page.send({ id: '6', op: { get: '/missing.txt' }, ty: 'Text', fr: 't', to: 'HTTP' });
    await page.send({ id: '7', op: { get: 'http://127.0.0.1:1/nothing' }, ty: 'Text', fr: 't', to: 'HTTP' });
    await page.send({ id: '8', op: 'put', fr: 't', to: 'HTTP' });
    await page.evaluate(() => new Promise(r => setTimeout(r, 500)));
    await page.drain();
    expect(replies).toEqual(expect.arrayContaining([
      { id: '5', re: 'second', ty: 'Text', fr: 'HTTP', to: 't' },
      { id: '6', ex: { get: 'status 404' }, fr: 'HTTP', to: 't' },
      { id: '7', ex: { get: 'failed' }, fr: 'HTTP', to: 't' },
      { id: '8', ex: { put: 'unhandled' }, fr: 'HTTP', to: 't' },
    ]));
    expect(replies).toHaveLength(4);
  });
});
