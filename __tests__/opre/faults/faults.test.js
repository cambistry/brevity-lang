import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// opre keeps every fault (notes/board-faults-2026-12-02.md): a handler's exception goes to the
// host, which appends it to the log the app names (`opre run --faults <log>`), one JSON
// object to a line, with the actor, the op, the message and the stack; its caller's `ex` is
// unchanged. A crash of the process is kept too, before it ends.
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'fixtures');
const repo = join(here, '..', '..', '..');
const entries = (log) => fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l));

describe('a handler\'s fault, kept in the log the app names', () => {
  let log, host, app;
  beforeEach(async () => {
    log = join(fs.mkdtempSync(join(os.tmpdir(), 'opre-faults-')), '.scratch', 'faults.log');
    host = await start([appOf('app', { root })], { faults: log });
    [app] = host.roots;
  });
  afterEach(() => host.close());

  it('with its actor, op, message and stack; its caller\'s ex is as it was', async () => {
    expect(await host.send(app, { id: '1', op: [0n, 'divide'], ty: ['Integer'], from: 'c' }))
      .toEqual({ id: '1', ex: { divide: 'error' }, to: 'c' });
    const [entry] = entries(log);
    expect(entry).toEqual({
      time: expect.any(String),
      actor: '__main__.bv',
      op: 'divide',
      message: { id: '1', op: ['0', 'divide'], ty: ['Integer'], from: 'c' },
      reason: 'Division by zero',
      stack: expect.stringMatching(/^RangeError: Division by zero\n\s+at /),
    });
  });

  it('one raised by a handler asserting what a class\'s instance replied', async () => {
    expect(await host.send(app, { id: '2', op: 'viaBox', from: 'c' }))
      .toEqual({ id: '2', ex: { viaBox: 'as Integer: got null' }, to: 'c' });
    expect(entries(log)).toEqual([{
      time: expect.any(String),
      actor: '__main__.bv',
      op: 'viaBox',
      message: { id: '2', op: 'viaBox', from: 'c' },
      reason: 'as Integer: got null',
      stack: expect.stringMatching(/^Error: as Integer: got null\n/),
    }]);
  });

  // A call that replies \`ex\` fails the handler that made it: the call's actor keeps its own fault,
  // and the handler's reads as the ex it got, which names the call and why.
  it('one from a call that failed, as the call\'s ex', async () => {
    expect(await host.send(app, { id: '4', op: 'viaCalc', from: 'c' }))
      .toEqual({ id: '4', ex: { viaCalc: 'error' }, to: 'c' });
    expect(entries(log)).toEqual([
      expect.objectContaining({ actor: 'calc.bv', op: 'half', reason: 'Division by zero' }),
      {
        time: expect.any(String),
        actor: '__main__.bv',
        op: 'viaCalc',
        message: { id: '4', op: 'viaCalc', from: 'c' },
        reason: '{"half":"error"}',
        stack: null,
      },
    ]);
  });

  it('a handler that doesn\'t fail leaves no entry', async () => {
    expect(await host.send(app, { id: '3', op: 'fine', from: 'c' })).toEqual({ id: '3', re: 1n, ty: 'Integer', to: 'c' });
    expect(fs.existsSync(log)).toBe(false);
  });
});

describe('with no log named', () => {
  it('a fault is its ex alone', async () => {
    const host = await start([appOf('app', { root })]);
    expect(await host.send(host.roots[0], { id: '1', op: [0n, 'divide'], ty: ['Integer'], from: 'c' }))
      .toEqual({ id: '1', ex: { divide: 'error' }, to: 'c' });
    host.close();
  });
});

describe('a crash, through `opre run --faults`', () => {
  const log = join(root, 'crash', '.scratch', 'faults.log');
  afterEach(() => fs.rmSync(join(root, 'crash', '.scratch'), { recursive: true, force: true }));

  it('is kept in the log, read from the app\'s folder, and ends the process', () => {
    const r = spawnSync(process.execPath, [join(repo, 'opre', 'opre.mjs'), 'run', '--faults', '.scratch/faults.log', '__tests__/opre/faults/fixtures/crash'], { cwd: repo, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/^Error: kaboom\n/);
    expect(entries(log)).toEqual([{
      time: expect.any(String),
      crash: true,
      reason: 'kaboom',
      stack: expect.stringMatching(/^Error: kaboom\n\s+at /),
    }]);
  });

  it('`--faults` takes a log', () => {
    const r = spawnSync(process.execPath, [join(repo, 'opre', 'opre.mjs'), 'run', '--faults'], { cwd: repo, encoding: 'utf8' });
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 2, stderr: 'usage: opre build [--target <t>] <actor> | opre run [--target <t>] [--faults <log>] [--trace <log>] <actor> [args…]\n' });
  });
});
