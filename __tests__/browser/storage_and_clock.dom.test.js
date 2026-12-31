import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// `Storage` and `Clock`, services of the browser as `HTTP` is. Storage keeps a Text under a key
// in the page's localStorage, so a later visit reads it: `get` replies it, or null; `put!` keeps
// one, its Text whole (a backslash and a `#<` as written), and a full store, or one the page may
// not reach (blocked), is an `ex`. Clock's `every` is heard as a subscription: the time, ISO-8601,
// at once with `immediate`, then each interval; an interval not above 0 is an `ex`. The page's
// script below runs first: it clears the store, keeps one Text as an earlier visit would have,
// and gives the Clock a test's timers, ticked by hand.
const html = `
  <html>
  <head>
    <script>
      localStorage.clear();
      localStorage.setItem('seeded', 'a' + String.fromCharCode(92) + 'b');
      const clock = { now: Date.UTC(2026, 11, 27, 12, 0, 0), fns: [] };
      globalThis.__bv_timers__ = {
        setInterval: (f, ms) => clock.fns.push(f),
        clearInterval: (t) => { clock.fns[t - 1] = null; },
        now: () => clock.now,
      };
      globalThis.__bv_tick__ = (ms) => { clock.now += ms; for (const f of clock.fns) if (f) f(); };
    </script>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/kept.bv"></script>
  </head>
  <body></body>
  </html>
`;

const kept = `use document
use Storage
use Clock
ticks *Integer = 0
last *Text = ""
sub... Clock.every(seconds: 60, immediate: true), (now Text) -> {
  ticks <- ticks + 1
  last <- now
}
@keep! = (key Text, value Text) -> {
  Storage.put!(key, value)
  t Text | null = Storage.get(key)
  return t
}
@drop! = (key Text) -> {
  Storage.remove!(key)
  t Text | null = Storage.get(key)
  return t
}
@keepIf! = (key Text, value Text) -> {
  if (value != "") {
    Storage.put!(key, value)
    ticks <- ticks + 1
  } else {
    Storage.remove!(key)
  }
  t Text | null = Storage.get(key)
  return t
}
@read = (key Text) -> {
  t Text | null = Storage.get(key)
  return t
}
@time = { return ticks, last }
`;

const sources = { '/kept.bv': kept };
const settle = (page) => page.evaluate(() => new Promise(r => setTimeout(r, 100)));

describe('browser Storage — get, put! and remove!', () => {
  it('reads a Text an earlier visit kept, and null for a key never kept', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/kept');
    await actor.sendAsync({ id: '1', op: { read: 'seeded' }, ty: 'Text' });
    await actor.sendAsync({ id: '2', op: { read: 'never' }, ty: 'Text' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([
      { id: '1', re: 'a\\\\b', ty: 'Text', fr: '/kept', to: '__connect_/kept' },
      { id: '2', re: null, ty: 'null', fr: '/kept', to: '__connect_/kept' },
    ]);
  });

  // A write in a branch of an `if` that stands as a statement, as in a body.
  it('keeps and drops in the branches of an if', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/kept');
    await actor.sendAsync({ id: '1', op: { 'keepIf!': ['k', 'v'] }, ty: ['Text', 'Text'] });
    await actor.sendAsync({ id: '2', op: { 'keepIf!': ['k', ''] }, ty: ['Text', 'Text'] });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([
      { id: '1', re: 'v', ty: 'Text', fr: '/kept', to: '__connect_/kept' },
      { id: '2', re: null, ty: 'null', fr: '/kept', to: '__connect_/kept' },
    ]);
  });

  it('keeps a Text whole, its backslash and `#<` as written, and reads it back', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/kept');
    await actor.sendAsync({ id: '1', op: { 'keep!': ['k', 'x\\\\y\\#<z>'] }, ty: ['Text', 'Text'] });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([{ id: '1', re: 'x\\\\y\\#<z>', ty: 'Text', fr: '/kept', to: '__connect_/kept' }]);
    expect(await page.evaluate(() => localStorage.getItem('k'))).toBe('x\\y#<z>');
  });

  it('drops a key\'s Text: read after, null', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/kept');
    await actor.sendAsync({ id: '1', op: { 'drop!': 'seeded' }, ty: 'Text' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([{ id: '1', re: null, ty: 'null', fr: '/kept', to: '__connect_/kept' }]);
    expect(await page.evaluate(() => localStorage.getItem('seeded'))).toBe(null);
  });

  it('a full store is an ex: the handler that met it fails', async () => {
    const page = await loadPage(html, { sources });
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('quota'); }; });
    const actor = await page.connectActor('/kept');
    await actor.sendAsync({ id: '1', op: { 'keep!': ['k', 'v'] }, ty: ['Text', 'Text'] });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([{ id: '1', ex: { 'keep!': 'error' }, fr: '/kept', to: '__connect_/kept' }]);
  });

  it('a blocked store is an ex, blocked, for get, put! and remove!: the handler that met it fails, never waits', async () => {
    const page = await loadPage(html, { sources });
    // Storage blocked (cookies refused): reaching localStorage throws a SecurityError.
    await page.evaluate(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } }));
    const actor = await page.connectActor('/kept');
    await actor.sendAsync({ id: '1', op: { read: 'seeded' }, ty: 'Text' });
    await actor.sendAsync({ id: '2', op: { 'keep!': ['k', 'v'] }, ty: ['Text', 'Text'] });
    const replies = [];
    await page.register('t', msg => replies.push(msg));
    await page.send({ id: '3', op: { get: 'k' }, ty: 'Text', fr: 't', to: 'Storage' });
    await page.send({ id: '4', op: { 'put!': ['k', 'v'] }, ty: ['Text', 'Text'], fr: 't', to: 'Storage' });
    await page.send({ id: '5', op: { 'remove!': 'k' }, ty: 'Text', fr: 't', to: 'Storage' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([
      { id: '1', ex: { read: 'error' }, fr: '/kept', to: '__connect_/kept' },
      { id: '2', ex: { 'keep!': 'error' }, fr: '/kept', to: '__connect_/kept' },
    ]);
    expect(replies).toEqual([
      { id: '3', ex: { get: 'blocked' }, fr: 'Storage', to: 't' },
      { id: '4', ex: { 'put!': 'blocked' }, fr: 'Storage', to: 't' },
      { id: '5', ex: { 'remove!': 'blocked' }, fr: 'Storage', to: 't' },
    ]);
  });

  it('put!, get and remove! to Storage: kept and read escaped as the wire has Text, a key dropped; full, an ex naming it; an op not its own, unhandled', async () => {
    const page = await loadPage(html, { sources });
    const replies = [];
    await page.register('t', msg => replies.push(msg));
    await page.send({ id: '1', op: { 'put!': ['k', 'a\\\\b'] }, ty: ['Text', 'Text'], fr: 't', to: 'Storage' });
    await page.send({ id: '2', op: { get: 'k' }, ty: 'Text', fr: 't', to: 'Storage' });
    await page.send({ id: '3', op: 'clear!', fr: 't', to: 'Storage' });
    await page.send({ id: '5', op: { 'remove!': 'seeded' }, ty: 'Text', fr: 't', to: 'Storage' });
    await settle(page);
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('quota'); }; });
    await page.send({ id: '4', op: { 'put!': ['k', 'v'] }, ty: ['Text', 'Text'], fr: 't', to: 'Storage' });
    await settle(page);
    await page.drain();
    expect(replies).toEqual([
      { id: '1', re: [], fr: 'Storage', to: 't' },
      { id: '2', re: 'a\\\\b', ty: 'Text', fr: 'Storage', to: 't' },
      { id: '3', ex: { 'clear!': 'unhandled' }, fr: 'Storage', to: 't' },
      { id: '5', re: [], fr: 'Storage', to: 't' },
      { id: '4', ex: { 'put!': 'full' }, fr: 'Storage', to: 't' },
    ]);
    expect(await page.evaluate(() => [localStorage.getItem('k'), localStorage.getItem('seeded')])).toEqual(['a\\b', null]);
  });
});

describe('browser Clock — every', () => {
  it('is heard at once, with `immediate`, and after each interval, with the time', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/kept');
    await settle(page);
    await actor.sendAsync({ id: '1', op: 'time' });
    await page.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(page);
    await actor.sendAsync({ id: '2', op: 'time' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([
      { id: '1', re: [1, '2026-12-27T12:00:00.000Z'], ty: ['Integer', 'Text'], fr: '/kept', to: '__connect_/kept' },
      { id: '2', re: [2, '2026-12-27T12:01:00.000Z'], ty: ['Integer', 'Text'], fr: '/kept', to: '__connect_/kept' },
    ]);
  });

  it('`$sub.` to Clock:every is heard each interval until `$unsub`; an op not its own, unhandled', async () => {
    const page = await loadPage(html, { sources });
    const replies = [];
    await page.register('t', msg => replies.push(msg));
    await page.send({ id: 's', op: { '$sub.': { seconds: 30 } }, ty: { seconds: 'Integer' }, fr: 't', to: 'Clock:every' });
    await page.evaluate(() => globalThis.__bv_tick__(30000));
    await page.send({ id: 's', op: '$unsub', fr: 't', to: 'Clock:every' });
    await page.evaluate(() => globalThis.__bv_tick__(30000));
    await page.send({ id: 'x', op: 'now', fr: 't', to: 'Clock' });
    await settle(page);
    await page.drain();
    expect(replies).toEqual([
      { id: 's', re: '2026-12-27T12:00:30.000Z', ty: 'Text', fr: 'Clock:every', to: 't' },
      { id: 'x', ex: { now: 'unhandled' }, fr: 'Clock', to: 't' },
    ]);
  });

  it('an interval not above 0 is refused, an ex, and never ticks', async () => {
    const page = await loadPage(html, { sources });
    const replies = [];
    await page.register('t', msg => replies.push(msg));
    await page.send({ id: 'z', op: { '$sub.': { seconds: 0 } }, ty: { seconds: 'Integer' }, fr: 't', to: 'Clock:every' });
    await page.send({ id: 'n', op: { '$sub.': { seconds: -5, immediate: true } }, ty: { seconds: 'Integer', immediate: 'Boolean' }, fr: 't', to: 'Clock:every' });
    await page.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(page);
    await page.drain();
    expect(replies).toEqual([
      { id: 'z', ex: { '$sub.': 'seconds not positive' }, fr: 'Clock:every', to: 't' },
      { id: 'n', ex: { '$sub.': 'seconds not positive' }, fr: 'Clock:every', to: 't' },
    ]);
  });
});
