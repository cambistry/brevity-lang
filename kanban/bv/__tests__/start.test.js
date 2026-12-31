import { EventEmitter } from 'events';
import { execFileSync, spawnSync } from 'child_process';
import { chmodSync, cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { basename, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, start } from '../../../wire/host.mjs';

// How the board starts (kanban/bv/__main__.bv): over the board named first on its command line,
// a relative one read from the folder it was run from, and on a terminal; or it says why not and
// ends (1, or 2 for no board named); with `--watch`, its print again on each change. Each over a root of
// its own: `link` makes .kanban a worktree's (a `.git` file in it), `repo` the root a checkout.
// The app is built once, in a root of its own, and each root starts with that build: its record
// is the source's, the compiler's and each file's address in the app, none of them the root.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const roots = [];
let built = null;
const rootWith = ({ link, repo }) => {
  const root = mkdtempSync(join(tmpdir(), 'board-start-'));
  roots.push(root);
  const app = join(root, 'kanban', 'bv');
  for (const d of [app, join(root, '.kanban', 'lists'), join(root, '.kanban', 'tickets')]) mkdirSync(d, { recursive: true });
  cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
  cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.wire-build|\.scratch/.test(src) });
  if (built) cpSync(join(built, 'kanban', 'bv', '.wire-build'), join(app, '.wire-build'), { recursive: true });
  writeFileSync(join(root, '.kanban', 'columns'), 'inbox   Inbox\n');
  writeFileSync(join(root, '.kanban', 'lists', 'inbox'), 'alpha\n');
  writeFileSync(join(root, '.kanban', 'tickets', 'alpha.md'), '# Alpha\n');
  if (link) writeFileSync(join(root, '.kanban', '.git'), 'gitdir: none\n');
  if (repo) execFileSync('git', ['init', '-q'], { cwd: root });
  return root;
};

// The app run, on a terminal or not, with these args (by default, the root's .kanban), from this
// folder: what it writes, to each stream, and its exit.
const run = (root, { tty = true, args = [join(root, '.kanban')], cwd = root } = {}) => {
  const seen = { out: '', err: '', exits: [] };
  const stdin = Object.assign(new EventEmitter(), { isTTY: tty, setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
  const proc = {
    env: {},
    stdin,
    stdout: Object.assign(new EventEmitter(), { columns: 80, rows: 24, write: (s) => { seen.out += s; return true; } }),
    stderr: { write: (s) => { seen.err += s; return true; } },
    on() {},
    exit: (code) => { seen.exits.push(code); },
  };
  return { seen, host: start([appOf('kanban/bv', { root })], { process: proc, args, cwd }) };
};
const SLOW = 30000;
// A condition awaited, for up to 25 s, within the case's SLOW.
const until = async (check) => {
  for (const end = Date.now() + 25000; Date.now() < end && !check();) await new Promise((r) => setTimeout(r, 20));
};

// The one build, its wait sized for a loaded machine: about 7 s alone, several times that after a
// full suite.
beforeAll(async () => {
  const root = rootWith({ link: true });
  await build(appOf('kanban/bv', { root }));
  built = root;
}, 180000);

const hosts = [];
afterAll(async () => {
  for (const h of hosts) (await h).close();
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

describe('the board starting', () => {
  it('ends 2 with how to run it when no board is named', async () => {
    const { seen, host } = run(rootWith({ link: true }), { args: [] });
    hosts.push(host);
    await until(() => seen.exits.length > 0);
    expect(seen).toEqual({ out: '', err: 'usage: wire run kanban/bv <board> [--print [status...] | --watch [status...]]\n', exits: [2] });
  }, SLOW);

  it('ends 2 with how to run it when a flag comes where the board goes', async () => {
    const { seen, host } = run(rootWith({ link: true }), { args: ['--print'] });
    hosts.push(host);
    await until(() => seen.exits.length > 0);
    expect(seen).toEqual({ out: '', err: 'usage: wire run kanban/bv <board> [--print [status...] | --watch [status...]]\n', exits: [2] });
  }, SLOW);

  it('ends 1 when the board\'s folder holds nothing', async () => {
    const root = rootWith({ link: true });
    const { seen, host } = run(root, { tty: false, args: [join(root, 'nowhere'), '--print'] });
    hosts.push(host);
    await until(() => seen.exits.length > 0);
    expect(seen).toEqual({ out: '', err: `board: no board at ${join(root, 'nowhere')}\n`, exits: [1] });
  }, SLOW);

  it('ends 1 when its .kanban holds no columns, lists or tickets', async () => {
    const root = rootWith({ link: true });
    for (const f of ['columns', 'lists/inbox', 'tickets/alpha.md']) rmSync(join(root, '.kanban', f));
    const { seen, host } = run(root, { tty: false, args: [join(root, '.kanban'), '--print'] });
    hosts.push(host);
    await until(() => seen.exits.length > 0);
    expect(seen).toEqual({ out: '', err: `board: no board at ${join(root, '.kanban')}\n`, exits: [1] });
  }, SLOW);

  // A read that fails is the process's crash (wire/wire.mjs): on stderr, and it ends 1, printing
  // nothing.
  it('--print ends 1 when a read fails, naming it', () => {
    const root = rootWith({ link: true });
    chmodSync(join(root, '.kanban', 'lists', 'inbox'), 0o000);
    const r = spawnSync(process.execPath, [join(bv, '..', '..', 'wire', 'wire.mjs'), 'run', 'kanban/bv', join(root, '.kanban'), '--print'], { cwd: root, encoding: 'utf8', timeout: 25000 });
    chmodSync(join(root, '.kanban', 'lists', 'inbox'), 0o644);
    expect([r.status, r.stdout, r.stderr.includes(`EACCES: permission denied, open '${join(root, '.kanban', 'lists', 'inbox')}'`)]).toEqual([1, '', true]);
  }, SLOW);

  it('ends 1 with the setup to run when the board is no worktree', async () => {
    const root = rootWith({ link: false });
    const { seen, host } = run(root);
    hosts.push(host);
    await until(() => seen.exits.length > 0);
    const board = join(root, '.kanban');
    expect(seen).toEqual({ out: '', err: `board: ${board} is no git worktree. Set up with:\n  git fetch origin kanban\n  git worktree add ${board} kanban\n`, exits: [1] });
  }, SLOW);

  it('ends 1 when stdin is no terminal, naming --print', async () => {
    const { seen, host } = run(rootWith({ link: true }), { tty: false });
    hosts.push(host);
    await until(() => seen.exits.length > 0);
    expect(seen).toEqual({ out: '', err: 'board: needs a terminal (or use --print [status...])\n', exits: [1] });
  }, SLOW);

  it('titles its tab with the checkout it is of', async () => {
    const root = rootWith({ link: true, repo: true });
    const { seen, host } = run(root);
    hosts.push(host);
    await until(() => seen.out.includes('Kanban'));
    expect(seen.out).toContain(`Kanban — ${basename(root)}`);
  }, SLOW);

  it('--watch prints the board, then again as it changes, each print ending with a line "."', async () => {
    const root = rootWith({ link: false });
    const { seen, host } = run(root, { tty: false, args: [join(root, '.kanban'), '--watch'] });
    hosts.push(host);
    await until(() => seen.out.endsWith('.\n'));
    expect(seen.out).toBe('## Inbox (inbox, 1)\n- Alpha  [alpha]\n\n.\n');
    writeFileSync(join(root, '.kanban', 'tickets', 'beta.md'), '# Beta\n');
    await until(() => seen.out.split('.\n').length > 2);
    expect(seen.out).toBe('## Inbox (inbox, 1)\n- Alpha  [alpha]\n\n.\n## Inbox (inbox, 2)\n- Alpha  [alpha]\n- Beta  [beta]\n\n.\n');
    expect(seen.exits).toEqual([]);
  }, SLOW);

  it('reads a relative board from the folder it was run from', async () => {
    const root = rootWith({ link: false });
    mkdirSync(join(root, 'boards', 'two', 'lists'), { recursive: true });
    mkdirSync(join(root, 'boards', 'two', 'tickets'));
    writeFileSync(join(root, 'boards', 'two', 'columns'), 'inbox   Inbox\n');
    writeFileSync(join(root, 'boards', 'two', 'tickets', 'gamma.md'), '# Gamma\n');
    const { seen, host } = run(root, { tty: false, args: ['two', '--watch'], cwd: join(root, 'boards') });
    hosts.push(host);
    await until(() => seen.out.endsWith('.\n'));
    expect(seen.out).toBe('## Inbox (inbox, 1)\n- Gamma  [gamma]\n\n.\n');
  }, SLOW);
});
