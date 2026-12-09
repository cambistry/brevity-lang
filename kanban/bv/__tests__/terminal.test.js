import { EventEmitter } from 'events';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// kanban/bv/system/terminal.mjs: the screen, keys, size, a command handed the terminal, and the
// terminal restored whatever happens. Its process, streams and spawn are stand-ins here.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const written = [];
const stdin = Object.assign(new EventEmitter(), {
  raw: false, paused: true,
  setRawMode(on) { this.raw = on; }, resume() { this.paused = false; }, pause() { this.paused = true; }, setEncoding() {},
});
const stdout = Object.assign(new EventEmitter(), { columns: 100, rows: 30, write: (s) => { written.push(s); return true; } });
const handlers = {};
const exits = [];
const proc = {
  env: { TERM_PROGRAM: 'iTerm.app' }, stdin, stdout,
  on: (event, fn) => { (handlers[event] ??= []).push(fn); },
  exit: (code) => { exits.push(code); for (const fn of handlers.exit ?? []) fn(code); },
};
const commands = [];
const spawn = (command, opts) => { commands.push({ command, opts, raw: stdin.raw }); return { status: 3 }; };
const host = await start([appOf('terminal', { root })], { process: proc, spawn });
const [app] = host.roots;
const settle = () => new Promise((r) => setImmediate(r));
let n = 0;
const ask = (op) => host.send(app, { id: String(++n), op, from: 'c' });
await settle();
const take = () => written.splice(0).join('');

describe('terminal', () => {
  it('size is told at once', async () => {
    expect(await ask('seen')).toEqual({ id: String(n), re: ['', 100n, 30n], ty: ['Text', 'Integer', 'Integer'], to: 'c' });
  });

  it('enter takes the screen: the title pushed and set, the alternate screen, mouse reporting, raw mode', async () => {
    expect(await ask('enter!')).toEqual({ id: String(n), re: [{ done: true }], ty: [{ done: 'Boolean' }], to: 'c' });
    await settle();
    expect(take()).toBe('\x1b[22;0t\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006h\x1b]0;Kanban\x07\x1b]1;Kanban\x07\x1b]2;Kanban\x07');
    expect({ raw: stdin.raw, paused: stdin.paused }).toEqual({ raw: true, paused: false });
  });

  it('paint draws the lines from the top, clearing what was there', async () => {
    await ask('paint!');
    await settle();
    expect(take()).toBe('\x1b[Hone\x1b[K\r\ntwo\x1b[K\x1b[J');
  });

  it('a key reaches the subscriber by name, or as its character; a mouse report is no key', async () => {
    stdin.emit('data', '\x1b[A');
    await settle();
    expect((await ask('seen')).re[0]).toBe('up');
    stdin.emit('data', 'x\x1b[<64;10;5M');
    await settle();
    expect((await ask('seen')).re[0]).toBe('x');
    stdin.emit('data', '\r');
    await settle();
    expect((await ask('seen')).re[0]).toBe('enter');
  });

  it('a resize reaches the subscriber', async () => {
    Object.assign(stdout, { columns: 120, rows: 40 });
    stdout.emit('resize');
    await settle();
    expect(await ask('seen')).toEqual({ id: String(n), re: ['enter', 120n, 40n], ty: ['Text', 'Integer', 'Integer'], to: 'c' });
  });

  it('a mouse report reaches the mouse\'s subscriber: the left button\'s press and release, and the wheel, at a cell from 0, 0', async () => {
    stdin.emit('data', '\x1b[<0;10;5M');
    await settle();
    expect(await ask('clicked')).toEqual({ id: String(n), re: ['press 9 4', 2n], ty: ['Text', 'Integer'], to: 'c' });
    stdin.emit('data', '\x1b[<0;10;5m');
    await settle();
    expect((await ask('clicked')).re[0]).toBe('release 9 4');
    stdin.emit('data', '\x1b[<64;1;1M');
    await settle();
    expect((await ask('clicked')).re[0]).toBe('wheel-up 0 0');
    stdin.emit('data', '\x1b[<65;3;2M');
    await settle();
    expect((await ask('clicked')).re[0]).toBe('wheel-down 2 1');
  });

  it('another button is no report; one cut across two reads is read whole; keys and reports mixed come in order', async () => {
    stdin.emit('data', '\x1b[<2;7;7M');
    await settle();
    expect((await ask('clicked')).re[0]).toBe('wheel-down 2 1');
    stdin.emit('data', 'q\x1b[<0;2');
    await settle();
    expect([(await ask('seen')).re[0], (await ask('clicked')).re[0]]).toEqual(['q', 'wheel-down 2 1']);
    stdin.emit('data', '0;8M');
    await settle();
    expect([(await ask('seen')).re[0], (await ask('clicked')).re[0]]).toEqual(['q', 'press 19 7']);
    stdin.emit('data', '\x1b[<0;20;8mz\x1b[B');
    await settle();
    expect([(await ask('seen')).re[0], (await ask('clicked')).re[0]]).toEqual(['down', 'release 19 7']);
  });

  it('motion with the left button held is a drag; of drags read at once, only the last is told', async () => {
    const before = (await ask('clicked')).re[1];
    stdin.emit('data', '\x1b[<0;5;5M\x1b[<32;6;5M');
    await settle();
    expect((await ask('clicked')).re).toEqual(['drag 5 4', before + 2n]);
    stdin.emit('data', '\x1b[<32;7;5M\x1b[<32;8;6M\x1b[<32;9;6M');
    await settle();
    expect((await ask('clicked')).re).toEqual(['drag 8 5', before + 3n]);
    stdin.emit('data', '\x1b[<32;10;6M\x1b[<0;10;6m');
    await settle();
    expect((await ask('clicked')).re).toEqual(['release 9 5', before + 5n]);
  });

  it('motion with no button held is a move; of moves read at once, only the last is told', async () => {
    const before = (await ask('clicked')).re[1];
    stdin.emit('data', '\x1b[<35;3;2M');
    await settle();
    expect((await ask('clicked')).re).toEqual(['move 2 1', before + 1n]);
    stdin.emit('data', '\x1b[<35;4;2M\x1b[<35;5;2M\x1b[<0;5;2M\x1b[<32;6;2M\x1b[<0;6;2m\x1b[<35;7;2M');
    await settle();
    expect((await ask('clicked')).re).toEqual(['move 6 1', before + 6n]);
  });

  // Sent to the terminal itself, as an actor of the app sends: `$unsub` names the subscription
  // by its id, its member and its sender, and nothing is replied (notes/reactive-reads-2026-12-04.md).
  it('a key subscription ended by $unsub hears no more keys; the app\'s own still does', async () => {
    const KEY = '../../../system/terminal:key';
    const first = host.send(app, { id: 'k', op: '$sub.', to: KEY, from: 'c' });
    await settle();
    stdin.emit('data', 'a');
    expect(await first).toEqual({ id: 'k', re: ['a'], ty: ['Text'], to: 'c' });
    let said = false;
    host.send(app, { id: 'k', op: '$unsub', to: KEY, from: 'c' }).then(() => { said = true; });
    await settle();
    stdin.emit('data', 'b');
    await settle();
    expect(said).toBe(false);
    expect((await ask('seen')).re[0]).toBe('b');
    expect(await host.send(app, { id: 'k', op: '$unsub', to: KEY, from: 'c' }))
      .toEqual({ id: 'k', ex: { $unsub: 'unhandled' }, to: 'c' });
  });

  it('a mouse subscription ended by $unsub hears no more reports', async () => {
    const MOUSE = '../../../system/terminal:mouse';
    const first = host.send(app, { id: 'm', op: '$sub.', to: MOUSE, from: 'c' });
    await settle();
    stdin.emit('data', '\x1b[<64;1;1M');
    expect((await first).re[0]).toEqual(expect.objectContaining({ x: 0n, y: 0n }));
    let said = false;
    host.send(app, { id: 'm', op: '$unsub', to: MOUSE, from: 'c' }).then(() => { said = true; });
    await settle();
    stdin.emit('data', '\x1b[<65;3;2M');
    await settle();
    expect(said).toBe(false);
    expect((await ask('clicked')).re[0]).toBe('wheel-down 2 1');
    expect(await host.send(app, { id: 'm', op: '$unsub', to: MOUSE, from: 'c' }))
      .toEqual({ id: 'm', ex: { $unsub: 'unhandled' }, to: 'c' });
  });

  // A key or a click has no value now: only `$sub.` takes them (notes/sub-quiet-2026-12-05.md).
  it('a $sub to keys or the mouse fails', async () => {
    expect(await host.send(app, { id: 'kk', op: '$sub', to: '../../../system/terminal:key', from: 'c' }))
      .toEqual({ id: 'kk', ex: { $sub: 'unhandled' }, to: 'c' });
    expect(await host.send(app, { id: 'mm', op: '$sub', to: '../../../system/terminal:mouse', from: 'c' }))
      .toEqual({ id: 'mm', ex: { $sub: 'unhandled' }, to: 'c' });
  });

  it('a size subscription ended by $unsub hears no more resizes', async () => {
    const SIZE = '../../../system/terminal:size';
    expect(await host.send(app, { id: 'z', op: '$sub', to: SIZE, from: 'c' }))
      .toEqual({ id: 'z', re: [{ columns: 120n, rows: 40n }], ty: [{ columns: 'Integer', rows: 'Integer' }], to: 'c' });
    let said = false;
    host.send(app, { id: 'z', op: '$unsub', to: SIZE, from: 'c' }).then(() => { said = true; });
    await settle();
    Object.assign(stdout, { columns: 90, rows: 20 });
    stdout.emit('resize');
    await settle();
    expect(said).toBe(false);
    expect(await ask('seen')).toEqual({ id: String(n), re: ['b', 90n, 20n], ty: ['Text', 'Integer', 'Integer'], to: 'c' });
    expect(await host.send(app, { id: 'z', op: '$unsub', to: SIZE, from: 'c' }))
      .toEqual({ id: 'z', ex: { $unsub: 'unhandled' }, to: 'c' });
  });

  it('hand gives the terminal to a command, takes it back, and replies its exit code', async () => {
    take();
    expect(await ask('hand!')).toEqual({ id: String(n), re: [3n], ty: ['Integer'], to: 'c' });
    expect(commands).toEqual([{ command: 'vi x.md', opts: { stdio: 'inherit', shell: true }, raw: false }]);
    expect(stdin.raw).toBe(true);
    expect(take()).toBe('\x1b[?1006l\x1b[?1003l\x1b[?1002l\x1b[?1000l\x1b[?25h\x1b[?1049l\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006h\x1b]0;Kanban\x07\x1b]1;Kanban\x07\x1b]2;Kanban\x07');
  });

  it('SIGTERM restores the terminal, then exits with 143', () => {
    take();
    for (const fn of handlers.SIGTERM) fn();
    expect(take()).toBe('\x1b[?1006l\x1b[?1003l\x1b[?1002l\x1b[?1000l\x1b[?25h\x1b[?1049l\x1b[23;0t');
    expect({ raw: stdin.raw, exits }).toEqual({ raw: false, exits: [143] });
  });

  it('it restores once: an exit after it writes nothing', () => {
    for (const fn of handlers.exit) fn(0);
    expect(take()).toBe('');
  });

  it('leave, after enter again, restores it too', async () => {
    await ask('enter!');
    await ask('leave!');
    await settle();
    expect(take()).toBe('\x1b[22;0t\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006h\x1b]0;Kanban\x07\x1b]1;Kanban\x07\x1b]2;Kanban\x07\x1b[?1006l\x1b[?1003l\x1b[?1002l\x1b[?1000l\x1b[?25h\x1b[?1049l\x1b[23;0t');
  });
});
