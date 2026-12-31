import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// `HTTP`, a service of the host (wire/http.mjs, notes/http-is-a-host-service-2026-12-27.md):
// `get` reads a URL and replies its body as Text once it's answered; a status not 2xx, or no
// response, is an `ex`. `fetch` is a stand-in: `/slow` answers after `/fast`, so two in flight
// are each answered as they come. On every target: the host answers it, whatever an actor's
// language.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const BODIES = { '/fast': 'fast', '/slow': 'slow', '/e1': 'a\\#<x>', '/e2': 'a\\\\b' };
const fetch = async (url) => {
  if (url === '/down') throw new Error('no response');
  if (url === '/slow') await new Promise((r) => setTimeout(r, 50));
  if (!Object.hasOwn(BODIES, url)) return { ok: false, status: 404, text: async () => 'not found' };
  return { ok: true, status: 200, text: async () => BODIES[url] };
};

describe.each(['js', 'erlang', 'rust'])('HTTP on %s', (target) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target, fetch });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('get replies the body, bound', async () => {
    expect(await host.send(app, { id: '1', op: { read: '/fast' }, ty: 'Text', fr: 'c' })).toEqual({ id: '1', re: 'fast', ty: 'Text', to: 'c' });
  });

  it('get replies the body as a function\'s whole value', async () => {
    expect(await host.send(app, { id: '2', op: { whole: '/fast' }, ty: 'Text', fr: 'c' })).toEqual({ id: '2', re: 'fast', ty: 'Text', to: 'c' });
  });

  it('a body is Text as the wire escapes it, whole: its backslash and `#<` kept', async () => {
    expect(await host.send(app, { id: '3', op: { read: '/e1' }, ty: 'Text', fr: 'c' })).toEqual({ id: '3', re: 'a\\\\\\#<x>', ty: 'Text', to: 'c' });
    expect(await host.send(app, { id: '3a', op: { size: '/e1' }, ty: 'Text', fr: 'c' })).toEqual({ id: '3a', re: 6n, ty: 'Integer', to: 'c' });
    expect(await host.send(app, { id: '3b', op: { size: '/e2' }, ty: 'Text', fr: 'c' })).toEqual({ id: '3b', re: 4n, ty: 'Integer', to: 'c' });
  });

  it('two reads in one function, each its own body', async () => {
    expect(await host.send(app, { id: '4', op: { both: ['/slow', '/fast'] }, ty: ['Text', 'Text'], fr: 'c' })).toEqual({ id: '4', re: 'slow+fast', ty: 'Text', to: 'c' });
  });

  it('a read that fails fails the function that made it', async () => {
    expect(await host.send(app, { id: '5', op: { read: '/missing' }, ty: 'Text', fr: 'c' })).toEqual({ id: '5', ex: { read: 'error' }, to: 'c' });
  });
});

describe('HTTP answered by the host', () => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { fetch });
    [app] = host.roots;
  });
  afterAll(() => host.close());

  it('get to HTTP replies the body', async () => {
    expect(await host.send(app, { id: '1', op: { get: '/fast' }, ty: 'Text', to: 'HTTP', fr: 'c' }))
      .toEqual({ id: '1', re: 'fast', ty: 'Text', to: 'c', fr: 'HTTP' });
  });

  // A `ty` reduces `[T]` to `T` at every level (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md):
  // the host refuses a tag in brackets, at its top or below, before a service reads it.
  it('a get whose tag holds a [T], at its top or inside, is refused', async () => {
    expect(await host.send(app, { id: '6', op: { get: '/fast' }, ty: ['Text'], to: 'HTTP', fr: 'c' }))
      .toEqual({ id: '6', ex: { get: 'bad_op' }, to: 'c', fr: 'HTTP' });
    expect(await host.send(app, { id: '7', op: { get: '/fast' }, ty: ['%t', 'List', ['Text']], to: 'HTTP', fr: 'c' }))
      .toEqual({ id: '7', ex: { get: 'bad_op' }, to: 'c', fr: 'HTTP' });
  });

  it('two in flight are each answered as they come: the slow one last', async () => {
    const order = [];
    const slow = host.send(app, { id: '2', op: { get: '/slow' }, ty: 'Text', to: 'HTTP', fr: 'c' }).then((r) => { order.push(r.id); return r; });
    const fast = host.send(app, { id: '3', op: { get: '/fast' }, ty: 'Text', to: 'HTTP', fr: 'c' }).then((r) => { order.push(r.id); return r; });
    expect(await slow).toEqual({ id: '2', re: 'slow', ty: 'Text', to: 'c', fr: 'HTTP' });
    expect(await fast).toEqual({ id: '3', re: 'fast', ty: 'Text', to: 'c', fr: 'HTTP' });
    expect(order).toEqual(['3', '2']);
  });

  it('a status not 2xx is an ex naming it', async () => {
    expect(await host.send(app, { id: '4', op: { get: '/missing' }, ty: 'Text', to: 'HTTP', fr: 'c' }))
      .toEqual({ id: '4', ex: { get: 'status 404' }, to: 'c', fr: 'HTTP' });
  });

  it('no response is an ex', async () => {
    expect(await host.send(app, { id: '5', op: { get: '/down' }, ty: 'Text', to: 'HTTP', fr: 'c' }))
      .toEqual({ id: '5', ex: { get: 'failed' }, to: 'c', fr: 'HTTP' });
  });

  it('HTTP answers only get', async () => {
    expect(await host.send(app, { id: '6', op: 'put', to: 'HTTP', fr: 'c' }))
      .toEqual({ id: '6', ex: { put: 'unhandled' }, to: 'c', fr: 'HTTP' });
  });
});
