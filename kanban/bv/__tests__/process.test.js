import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// kanban/bv/system/process.mjs: the process an app runs in. It sees a stand-in for Node's
// process here, so its exits and signal handlers can be watched.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const exits = [];
const handlers = {};
const said = [];
const proc = { env: { HOME: '/home/ada' }, stdout: { write: (t) => { said.push(t); return true; } }, on: (signal, fn) => { handlers[signal] = fn; }, exit: (code) => { exits.push(code); } };
// Commands run here go to a stand-in: it records each, and exits 0 but for `false`.
const ran = [];
const spawn = (command, opts) => { ran.push({ command, input: opts.input }); return command === 'false' ? { status: 127, stderr: 'false: not found\n' } : { status: 0, stderr: '' }; };
const host = await start([appOf('app', { root })], { process: proc, spawn, args: ['--print', 'inbox'] });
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

  it('run runs a command with its input on stdin, and replies its exit code and why it failed', async () => {
    expect(await host.send(app, { id: '5', op: [[{ command: 'pbcopy', input: 'A title' }], 'run!'], ty: [[{ command: 'Text', input: 'Text' }]], from: 'c' }))
      .toEqual({ id: '5', re: [{ code: 0n, err: '' }], ty: [{ code: 'Integer', err: 'Text' }], to: 'c' });
    expect(await host.send(app, { id: '6', op: [[{ command: 'false', input: '' }], 'run!'], ty: [[{ command: 'Text', input: 'Text' }]], from: 'c' }))
      .toEqual({ id: '6', re: [{ code: 127n, err: 'false: not found' }], ty: [{ code: 'Integer', err: 'Text' }], to: 'c' });
    expect(ran).toEqual([{ command: 'pbcopy', input: 'A title' }, { command: 'false', input: '' }]);
  });

  it('args are the app\'s command-line arguments', async () => {
    expect(await host.send(app, { id: '7', op: 'args', from: 'c' }))
      .toEqual({ id: '7', re: [['--print', 'inbox']], ty: [['%t', 'List', ['Text']]], to: 'c' });
  });

  it('write writes to stdout', async () => {
    expect(await host.send(app, { id: '8', op: [[{ text: 'one\ntwo' }], 'say!'], ty: [[{ text: 'Text' }]], from: 'c' }))
      .toEqual({ id: '8', re: [{ done: true }], ty: [{ done: 'Boolean' }], to: 'c' });
    expect(said).toEqual(['one\ntwo']);
  });

  it('what it\'s sent is read plain: a backslash, escaped on the wire, is written as itself', async () => {
    said.length = 0;
    expect(await host.send(app, { id: '9', op: [[{ text: 'a \\\\ b' }], 'say!'], ty: [[{ text: 'Text' }]], from: 'c' }))
      .toEqual({ id: '9', re: [{ done: true }], ty: [{ done: 'Boolean' }], to: 'c' });
    expect(said).toEqual(['a \\ b']);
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
