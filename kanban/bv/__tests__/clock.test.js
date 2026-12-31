import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// kanban/bv/system/clock.mjs: ticks, answered as a subscription. Its timers are stand-ins here,
// ticked by hand, and its time is fixed.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const intervals = [];
const cleared = [];
const NOW = Date.UTC(2026, 10, 29, 12, 0, 0);
const timers = {
  setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
  clearInterval: (t) => { cleared.push(t); },
  setTimeout: () => 0,
  clearTimeout: () => {},
  now: () => NOW,
};
const host = await start([appOf('clock', { root })], { timers });
const [app] = host.roots;
const settle = () => new Promise((r) => setImmediate(r));
await settle();
const counts = (id) => host.send(app, { id, op: 'counts', fr: 'c' });

describe('clock', () => {
  it('each subscription sets an interval of its seconds', () => {
    expect(intervals.map(i => i.ms)).toEqual([15000, 60000]);
  });

  it('the first tick comes after the interval, unless immediate asks for one at once', async () => {
    expect(await counts('1')).toEqual({ id: '1', re: [0n, 1n, ''], ty: ['Integer', 'Integer', 'Text'], to: 'c' });
  });

  it('each tick reaches the handler, with the time', async () => {
    intervals[0].fn();
    intervals[0].fn();
    await settle();
    expect(await counts('2')).toEqual({ id: '2', re: [2n, 1n, '2026-11-29T12:00:00.000Z'], ty: ['Integer', 'Integer', 'Text'], to: 'c' });
  });

  // Sent to the clock itself, as an actor of the app sends: `$unsub` names the subscription
  // by its id and its sender, and nothing is replied (notes/reactive-reads-2026-12-04.md).
  it('a subscription ended by $unsub ticks no more, and its interval is cleared', async () => {
    const CLOCK = '../../../system/clock:every';
    const first = host.send(app, { id: 't', op: { '$sub.': { seconds: 5 } }, ty: { seconds: 'Integer' }, to: CLOCK, fr: 'c' });
    await settle();
    intervals[2].fn();
    expect(await first).toEqual({ id: 't', re: '2026-11-29T12:00:00.000Z', ty: 'Text', to: 'c' });
    let said = false;
    host.send(app, { id: 't', op: '$unsub', to: CLOCK, fr: 'c' }).then(() => { said = true; });
    await settle();
    expect(cleared).toEqual([3]);
    expect(said).toBe(false);
    expect(await host.send(app, { id: 't', op: '$unsub', to: CLOCK, fr: 'c' }))
      .toEqual({ id: 't', ex: { $unsub: 'unhandled' }, to: 'c' });
  });

  // A clock has no value now: only `$sub.` takes its ticks (notes/sub-quiet-2026-12-05.md).
  it('a $sub to it fails', async () => {
    expect(await host.send(app, { id: 'u', op: { $sub: { seconds: 5 } }, ty: { seconds: 'Integer' }, to: '../../../system/clock:every', fr: 'c' }))
      .toEqual({ id: 'u', ex: { $sub: 'unhandled' }, to: 'c' });
  });

  // The host closing ends the clock's intervals: none is left to keep the process running.
  it('as its host closes, every interval it holds is cleared', async () => {
    await host.close();
    expect(cleared).toEqual([3, 1, 2]);
  });
});
