import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// An element taken off the page ends its holes' subscriptions, each with an `$unsub` to what it
// reads, so only what is on the page is told of changes; put back on, each is subscribed to again.
// A node moved in one go stays subscribed. `pub` stands in for the actor whose functions the
// holes are. Each case, a page: an `<li>` with a child hole and a `title` hole, put on the page.

const html = `<html><head>
  <script type="module" src="/src/codegen/browser/brevity.js"></script>
  </head><body></body></html>`;

describe("an element's holes, on the page and off it", () => {
  let page, pub;
  const to = (address) => ({ sendAsync: (msg) => page.send({ ...msg, fr: 'test', to: address }) });
  beforeEach(async () => {
    page = await loadPage(html);
    pub = [];
    await page.register('pub', msg => pub.push(msg));
    await page.register('test', () => {});
    await to('document').sendAsync({ id: '1', op: 'body' });
    await to('HTML:li').sendAsync({ id: '2', op: { $new: { children: '#<pub:@0>', title: '#<pub:@1>' } }, ty: { children: ['%t', 'List', '*'], title: '*' } });
    await to('HTML:body:1').sendAsync({ id: '3', op: { 'append!': '#<HTML:li:1>' }, ty: 'HTML:li' });
  });
  afterEach(() => page.close());

  it('made, it subscribes to each, and on the page keeps them', async () => {
    await page.send({ id: '_sub_2', re: 'one', ty: 'Text', fr: 'pub', to: 'HTML:li:1' });
    expect(pub).toEqual([
      { id: '_sub_1', op: '$sub', to: ':@1', fr: 'HTML:li:1' },
      { id: '_sub_2', op: '$sub', to: ':@0', fr: 'HTML:li:1' },
    ]);
    expect(await page.evaluate(() => document.body.innerHTML)).toBe('<li>one</li>');
  });

  it('taken off, it ends each', async () => {
    await to('HTML:li:1').sendAsync({ id: '4', op: 'remove!' });
    expect(pub.slice(2)).toEqual([
      { id: '_sub_1', op: '$unsub', to: ':@1', fr: 'HTML:li:1' },
      { id: '_sub_2', op: '$unsub', to: ':@0', fr: 'HTML:li:1' },
    ]);
  });

  it('put back on, it subscribes to each again, and a reply to an ended one says nothing', async () => {
    await to('HTML:li:1').sendAsync({ id: '4', op: 'remove!' });
    await to('HTML:body:1').sendAsync({ id: '5', op: { 'append!': '#<HTML:li:1>' }, ty: 'HTML:li' });
    expect(pub.slice(4)).toEqual([
      { id: '_sub_3', op: '$sub', to: ':@1', fr: 'HTML:li:1' },
      { id: '_sub_4', op: '$sub', to: ':@0', fr: 'HTML:li:1' },
    ]);
    await page.send({ id: '_sub_2', re: 'stale', ty: 'Text', fr: 'pub', to: 'HTML:li:1' });
    await page.send({ id: '_sub_4', re: 'two', ty: 'Text', fr: 'pub', to: 'HTML:li:1' });
    expect(await page.evaluate(() => document.body.innerHTML)).toBe('<li>two</li>');
  });

  it('moved into another element on the page, it keeps them; that element taken off, it ends each', async () => {
    await to('HTML:ul').sendAsync({ id: '4', op: { $new: { children: [] } }, ty: { children: ['%t', 'List', '*'] } });
    await to('HTML:body:1').sendAsync({ id: '5', op: { 'append!': '#<HTML:ul:1>' }, ty: 'HTML:ul' });
    await to('HTML:ul:1').sendAsync({ id: '6', op: { 'append!': '#<HTML:li:1>' }, ty: 'HTML:li' });
    expect(await page.evaluate(() => document.body.innerHTML)).toBe('<ul><li></li></ul>');
    expect(pub.slice(2)).toEqual([]);
    await to('HTML:ul:1').sendAsync({ id: '7', op: 'remove!' });
    expect(pub.slice(2)).toEqual([
      { id: '_sub_1', op: '$unsub', to: ':@1', fr: 'HTML:li:1' },
      { id: '_sub_2', op: '$unsub', to: ':@0', fr: 'HTML:li:1' },
    ]);
  });
});
