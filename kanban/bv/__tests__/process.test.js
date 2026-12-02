import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// kanban/bv/process.mjs: the process an app runs in. It sees a stand-in for Node's
// process here, so its exits and signal handlers can be watched.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const exits = [];
const handlers = {};
const proc = { env: { HOME: '/home/ada' }, on: (signal, fn) => { handlers[signal] = fn; }, exit: (code) => { exits.push(code); } };
// Commands run here go to a stand-in: it records each, and exits 0 but for `false`.
const ran = [];
const spawn = (command, opts) => { ran.push({ command, input: opts.input }); return { status: command === 'false' ? 1 : 0 }; };
const host = await start([appOf('app', { root })], { process: proc, spawn });
const [app] = host.roots;

describe('process', () => {
  it('env gives a variable that is set', async () => {
    expect(await host.send(app, { id: '1', op: [[{ name: 'HOME' }], 'env'], ty: [[{ name: 'Text' }]], from: 'c' }))
      .toEqual({ id: '1', re: ['/home/ada'], ty: ['Text'], to: 'c' });
  });

  it('env gives the fallback for one that is not', async () => {
    expect(await host.send(app, { id: '2', op: [[{ name: 'NOPE' }], 'env'], ty: [[{ name: 'Text' }]], from: 'c' }))
      .toEqual({ id: '2', re: ['none'], ty: ['Text'], to: 'c' });
  });

  it('today is the local date', async () => {
    expect(await host.send(app, { id: '3', op: 'today', from: 'c' }))
      .toEqual({ id: '3', re: [expect.stringMatching(/^\d{4}-\d\d-\d\d$/)], ty: ['Text'], to: 'c' });
  });

  it('run runs a command with its input on stdin, and replies its exit code', async () => {
    expect(await host.send(app, { id: '5', op: [[{ command: 'pbcopy', input: 'A title' }], 'run!'], ty: [[{ command: 'Text', input: 'Text' }]], from: 'c' }))
      .toEqual({ id: '5', re: [0n], ty: ['Integer'], to: 'c' });
    expect(await host.send(app, { id: '6', op: [[{ command: 'false', input: '' }], 'run!'], ty: [[{ command: 'Text', input: 'Text' }]], from: 'c' }))
      .toEqual({ id: '6', re: [1n], ty: ['Integer'], to: 'c' });
    expect(ran).toEqual([{ command: 'pbcopy', input: 'A title' }, { command: 'false', input: '' }]);
  });

  it('exit ends the process with its code', async () => {
    expect(await host.send(app, { id: '4', op: [[{ code: 3n }], 'quit!'], ty: [[{ code: 'Integer' }]], from: 'c' }))
      .toEqual({ id: '4', re: [{ done: true }], ty: [{ done: 'Boolean' }], to: 'c' });
    await new Promise((r) => setImmediate(r));
    expect(exits).toEqual([3]);
  });

  it('SIGTERM and SIGHUP end it with their conventional codes', () => {
    handlers.SIGTERM();
    handlers.SIGHUP();
    expect(exits).toEqual([3, 143, 129]);
  });
});
