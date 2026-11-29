import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// kanban/bv/clock.mjs: ticks, answered as a subscription. Its timers are stand-ins here,
// ticked by hand, and its time is fixed.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const intervals = [];
const NOW = Date.UTC(2026, 10, 29, 12, 0, 0);
const timers = {
  setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
  clearInterval: () => {},
  setTimeout: () => 0,
  clearTimeout: () => {},
  now: () => NOW,
};
const host = await start([appOf('clock', { root })], { timers });
const [app] = host.roots;
const settle = () => new Promise((r) => setImmediate(r));
host.run();
await settle();
const counts = (id) => host.send(app, { id, op: 'counts', from: 'c' });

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
});
