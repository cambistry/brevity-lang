import { EventEmitter } from 'events';
import { execFileSync } from 'child_process';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// The board's sync with GitHub (kanban/bv/model/sync.bv), against repositories of its own: an
// origin, the board's .kanban cloned from it on `kanban`, and another station's clone. What it
// syncs with is its .config.yml's, `origin` and `kanban` without one. Its clock
// is a stand-in, ticked by hand. A reversed run (the cursor) shows as «…», a carried card as […].
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-sync-'));
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
const origin = join(root, 'origin.git');
const seed = join(root, 'seed');
const other = join(root, 'other');
const kanban = join(root, '.kanban');
git(root, 'init', '-q', '--bare', '-b', 'kanban', origin);
git(root, 'clone', '-q', origin, seed);
git(seed, 'checkout', '-q', '-b', 'kanban');
for (const d of ['lists', 'tickets']) mkdirSync(join(seed, d), { recursive: true });
writeFileSync(join(seed, 'columns'), 'inbox   Inbox\ntodo    To Do\n');
writeFileSync(join(seed, 'lists', 'inbox'), 'alpha\nbeta\n');
writeFileSync(join(seed, 'tickets', 'alpha.md'), '# Alpha\n');
writeFileSync(join(seed, 'tickets', 'beta.md'), '# Beta\n');
git(seed, 'add', '-A');
git(seed, 'commit', '-q', '-m', 'seed');
git(seed, 'push', '-q', 'origin', 'kanban');
git(root, 'clone', '-q', '-b', 'kanban', origin, kanban);
git(root, 'clone', '-q', '-b', 'kanban', origin, other);
git(kanban, 'config', 'user.name', 't');
git(kanban, 'config', 'user.email', 't@t');

const app = join(root, 'kanban', 'bv');
mkdirSync(app, { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.wire-build|\.scratch/.test(src) });

const intervals = [];
const timers = { setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; }, clearInterval() {}, setTimeout, clearTimeout, now: () => Date.now() };
const written = [];
// Every paint, kept: what a person could have seen between two the test looks at.
const painted = [];
const stdin = Object.assign(new EventEmitter(), { isTTY: true, setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 90, rows: 9, write: (s) => { written.push(s); if (s.startsWith('\x1b[H')) painted.push(s); return true; } });
const exits = [];
const proc = { env: {}, stdin, stdout, on() {}, exit: (code) => { exits.push(code); } };
const host = await start([appOf('kanban/bv', { root })], { args: [join(root, '.kanban')], process: proc, timers, spawn: () => ({ status: 0 }) });

// The cursor's card as «…» and a carried one as […]: each style runs to the reset that doesn't
// start it again (a claim's colours inside it reset and restart it).
const span = (open, l, r) => (s) => s.replace(new RegExp(`${open}((?:[^\\x1b]|\\x1b\\[0m${open}|\\x1b\\[(?!0m)[0-9;]*m)*)\\x1b\\[0m`, 'g'), (_, inner) => `${l}${inner}${r}`);
const marked = (s) => span('\\x1b\\[30;43m', '[', ']')(span('\\x1b\\[(?:1;)?7m', '«', '»')(s));

// The screen after the next paint, its trailing spaces dropped.
const screen = async () => {
  for (const end = Date.now() + 10000; Date.now() < end && !written.some((w) => w.startsWith('\x1b[H'));) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 30));
  const last = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? '';
  written.length = 0;
  return marked(last).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
    .split('\r\n').map((l) => l.trimEnd());
};
const key = async (k) => { stdin.emit('data', k); return screen(); };
// A sync's work is git's: wait for what it shows.
// A condition awaited, for up to 15 s: a loaded machine runs git slowly.
const until = async (check) => {
  for (const end = Date.now() + 15000; Date.now() < end;) { if (await check()) return; await new Promise((r) => setTimeout(r, 25)); }
};
const atOrigin = (path) => git(root, '--git-dir', origin, 'show', `kanban:${path}`);
// The board's model's columns, as `status:card,card`: what a key acts on.
const held = async () => (await host.send(host.roots[0], { id: 'h', op: 'columns', to: './model/board', fr: 'c' })).re
  .map((c) => `${c.slug}:${c.cards.join(',')}`).join(' ');

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the board\'s sync', () => {
  it('polls on a clock of 15 seconds', async () => {
    await screen();
    expect(intervals.map((i) => i.ms)).toEqual([15000]);
  });

  it('a move is committed, as `order`, and pushed', async () => {
    await key('f');
    await key(' ');
    await key('\x1b[C');
    await key('\r');
    await until(() => git(root, '--git-dir', origin, 'log', '-1', '--format=%s', 'kanban') === 'order');
    expect(git(root, '--git-dir', origin, 'log', '-1', '--format=%s', 'kanban')).toBe('order');
    expect(atOrigin('lists/todo')).toBe('alpha');
    expect(atOrigin('lists/inbox')).toBe('beta');
  });

  it('each tick fetches and rebases: another station\'s move shows', async () => {
    git(other, 'pull', '-q', '--rebase');
    writeFileSync(join(other, 'lists', 'todo'), 'alpha\nbeta\n');
    writeFileSync(join(other, 'lists', 'inbox'), '');
    git(other, 'commit', '-q', '-am', 'order');
    git(other, 'push', '-q', 'origin', 'kanban');
    intervals[0].fn();
    let lines = await screen();
    for (let i = 0; i < 20 && !lines[0].includes('/ 2'); i++) lines = await screen();
    expect(lines[0]).toBe(' Inbox 0                                      « To Do 1 / 2                               »');
  });

  it('r reads the disk, not origin: another station\'s move shows on the next tick', async () => {
    git(other, 'pull', '-q', '--rebase');
    writeFileSync(join(other, 'lists', 'inbox'), 'beta\n');
    writeFileSync(join(other, 'lists', 'todo'), 'alpha\n');
    git(other, 'commit', '-q', '-am', 'order');
    git(other, 'push', '-q', 'origin', 'kanban');
    expect((await key('r'))[0]).toBe(' Inbox 0                                      « To Do 1 / 2                               »');
    intervals[0].fn();
    let lines = await screen();
    for (let i = 0; i < 20 && !lines[0].includes('Inbox 1'); i++) lines = await screen();
    expect(lines[0]).toBe(' Inbox 1                                      « To Do 1 / 1                               »');
  });

  it('a move made while origin moved is made again over what came in, and both are pushed', async () => {
    git(other, 'pull', '-q', '--rebase');
    writeFileSync(join(other, 'lists', 'todo'), 'alpha\ngamma\n');
    git(other, 'commit', '-q', '-am', 'order');
    git(other, 'push', '-q', 'origin', 'kanban');
    await key(' ');
    await key('\x1b[D');
    painted.length = 0;
    await key('\r');
    await until(() => atOrigin('lists/todo') === 'gamma');
    // Into Inbox: out of every list.
    expect([atOrigin('lists/inbox'), atOrigin('lists/todo')]).toEqual(['beta', 'gamma']);
    // Its rebase put the lists back as committed, alpha in To Do, and made the move again: the
    // board never showed alpha back there meanwhile.
    const inTodo = painted.filter((p) => marked(p).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').split('\r\n').some((l) => l.slice(46).includes('Alpha')));
    expect(inTodo).toEqual([]);
  });

  it('a first push makes origin\'s branch', async () => {
    // The last test's pushes done, the clone and origin at one commit, before its branch goes;
    // and the board come to its lists: its sync made its move again over what came in, with
    // the lists between.
    await until(() => git(kanban, 'rev-parse', 'HEAD') === git(root, '--git-dir', origin, 'rev-parse', 'kanban'));
    await until(async () => (await held()) === 'inbox:alpha,beta todo:gamma');
    git(root, '--git-dir', origin, 'update-ref', '-d', 'refs/heads/kanban');
    git(kanban, 'update-ref', '-d', 'refs/remotes/origin/kanban');
    await key(' ');
    await key('\x1b[C');
    await key('\r');
    await until(() => { try { return atOrigin('lists/todo') === 'alpha\ngamma'; } catch { return false; } });
    expect([atOrigin('lists/inbox'), atOrigin('lists/todo')]).toEqual(['beta', 'alpha\ngamma']);
  });

  it('a change to the columns file is committed with the next move, and pushed', async () => {
    writeFileSync(join(kanban, 'columns'), 'inbox   Inbox\ntodo    To Do\ndone    Done\n');
    await until(async () => (await held()) === 'inbox:beta todo:alpha,gamma done:');
    await key(' ');
    await key('\x1b[C');
    await key('\r');
    await until(() => { try { return atOrigin('lists/done') === 'alpha'; } catch { return false; } });
    expect([atOrigin('columns'), atOrigin('lists/done')]).toEqual(['inbox   Inbox\ntodo    To Do\ndone    Done', 'alpha']);
  });

  it('a ticket in Review whose branch holds origin\'s main, and one in Done, are checked: white, and green', async () => {
    // Origin's main, gamma's branch from before its last commit, beta's from after.
    git(seed, 'checkout', '-q', '--orphan', 'main');
    git(seed, 'commit', '-q', '--allow-empty', '-m', 'one');
    git(seed, 'branch', 't/gamma');
    git(seed, 'commit', '-q', '--allow-empty', '-m', 'two');
    git(seed, 'branch', 't/beta');
    git(seed, 'push', '-q', 'origin', 'main', 't/gamma', 't/beta');
    git(other, 'pull', '-q', '--rebase');
    writeFileSync(join(other, 'columns'), 'inbox   Inbox\nreview  Review\ndone    Done\n');
    writeFileSync(join(other, 'lists', 'inbox'), '');
    writeFileSync(join(other, 'lists', 'todo'), '');
    writeFileSync(join(other, 'lists', 'review'), 'beta\ngamma\n');
    writeFileSync(join(other, 'lists', 'done'), 'alpha\n');
    git(other, 'add', '-A');
    git(other, 'commit', '-q', '-m', 'order');
    git(other, 'push', '-q', 'origin', 'kanban');
    painted.length = 0;
    intervals[0].fn();
    await until(async () => (await held()) === 'inbox: review:beta,gamma done:alpha');
    await key('}');
    let lines = await key('\x1b[D');
    for (let i = 0; i < 20 && !lines[2].startsWith('«✓'); i++) lines = await screen();
    expect(lines.slice(0, 4)).toEqual([
      '«‹Review 1 / 2                              »    Done 1',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      // Beta's branch is on origin: its `⎇`.
      '«✓ Beta ⎇                                   »   ✓ Alpha',
      '- gamma  (not found here: no ticket file in',
    ]);
    const last = painted[painted.length - 1];
    expect(last).toContain('\x1b[97m✓\x1b[39m\x1b[7m Beta');
    expect(last).toContain('\x1b[32m✓\x1b[39m Alpha');
  });

  it('a card with work kept on it ends in `⎇`: green for a worktree here, yellow for a branch alone, here or on origin', async () => {
    // Alpha's worktree, here; beta's and gamma's branches, origin's (the case above).
    git(kanban, 'worktree', 'add', '-q', join(root, 'alpha-tree'), '-b', 't/alpha');
    painted.length = 0;
    intervals[0].fn();
    await until(() => painted.some((p) => p.includes('\x1b[32m⎇')));
    let lines = await screen();
    expect(lines.slice(2, 3)).toEqual(['«✓ Beta ⎇                                   »   ✓ Alpha ⎇']);
    const last = painted[painted.length - 1];
    expect(last).toContain('Alpha \x1b[32m⎇\x1b[39m');
    expect(last).toContain('Beta \x1b[33m⎇\x1b[39m\x1b[7m');
    // Its worktree gone, its branch kept: yellow; its branch gone too: nothing.
    git(kanban, 'worktree', 'remove', join(root, 'alpha-tree'));
    painted.length = 0;
    intervals[0].fn();
    await until(() => painted.some((p) => p.includes('Alpha \x1b[33m⎇')));
    expect(painted[painted.length - 1]).toContain('Alpha \x1b[33m⎇\x1b[39m');
    git(kanban, 'branch', '-q', '-D', 't/alpha');
    painted.length = 0;
    intervals[0].fn();
    await until(() => painted.some((p) => !p.includes('Alpha \x1b[33m')));
    lines = await screen();
    expect(lines.slice(2, 3)).toEqual(['«✓ Beta ⎇                                   »   ✓ Alpha']);
  });

  it('a branch\'s state is computed from git: `↑` when origin hasn\'t all of it, a red `✗` when it conflicts with origin\'s main, a trial merge that fails said', async () => {
    // Alpha's branch from main, f.txt changed there and on main: pushed, then a commit here.
    // Main moves past Beta's branch, which loses its `✓`, and is put back after, whatever fails.
    git(seed, 'checkout', '-q', 'main');
    const was = git(seed, 'rev-parse', 'main');
    const path = process.env.PATH;
    // A git with no `merge-tree --write-tree` (before 2.38), standing in for the one on PATH.
    const bin = join(root, 'old-git');
    mkdirSync(bin, { recursive: true });
    const real = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
    writeFileSync(join(bin, 'git'), `#!/bin/sh\nif [ "$1" = merge-tree ]; then echo "error: unknown option \\\`write-tree'" >&2; exit 129; fi\nexec ${real} "$@"\n`, { mode: 0o755 });
    try {
      writeFileSync(join(seed, 'f.txt'), 'base\n');
      git(seed, 'add', 'f.txt');
      git(seed, 'commit', '-q', '-m', 'base');
      git(seed, 'checkout', '-q', '-b', 't/alpha');
      writeFileSync(join(seed, 'f.txt'), 'alpha\n');
      git(seed, 'commit', '-q', '-am', 'alpha');
      git(seed, 'checkout', '-q', 'main');
      writeFileSync(join(seed, 'f.txt'), 'main\n');
      git(seed, 'commit', '-q', '-am', 'main');
      git(seed, 'push', '-q', 'origin', 'main', 't/alpha');
      git(kanban, 'fetch', '-q', 'origin', '+refs/heads/t/alpha:refs/heads/t/alpha');
      painted.length = 0;
      intervals[0].fn();
      await until(() => painted.some((p) => p.includes('\x1b[31m✗')));
      let lines = await screen();
      expect(lines.slice(2, 3)).toEqual(['«- Beta ⎇                                   »   ✓ Alpha ⎇✗']);
      expect(painted[painted.length - 1]).toContain('Alpha \x1b[33m⎇\x1b[39m\x1b[31m✗\x1b[39m');
      // A commit here origin hasn't.
      git(kanban, 'update-ref', 'refs/heads/t/alpha', git(kanban, 'commit-tree', 't/alpha^{tree}', '-p', 't/alpha', '-m', 'more'));
      painted.length = 0;
      intervals[0].fn();
      await until(() => painted.some((p) => p.includes('⎇\x1b[39m↑')));
      lines = await screen();
      expect(lines.slice(2, 3)).toEqual(['«- Beta ⎇                                   »   ✓ Alpha ⎇↑✗']);
      // A trial merge that fails is said, its branch not shown clean or conflicted.
      process.env.PATH = `${bin}:${path}`;
      painted.length = 0;
      intervals[0].fn();
      await until(() => painted.some((p) => p.includes('trial merge')));
      const said = painted.map((p) => marked(p).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')).find((p) => p.includes('trial merge'));
      expect(said).toContain("sync: a trial merge of t/alpha failed: error: unknown option `write-tree'");
    } finally {
      process.env.PATH = path;
      // Its branch gone, here and on origin; and main as it was.
      git(seed, 'checkout', '-q', 'main');
      git(seed, 'reset', '-q', '--hard', was);
      git(seed, 'push', '-q', '-f', 'origin', 'main');
      if (git(kanban, 'branch', '--list', 't/alpha')) git(kanban, 'branch', '-q', '-D', 't/alpha');
      if (git(seed, 'ls-remote', '--heads', 'origin', 't/alpha')) git(seed, 'push', '-q', 'origin', ':refs/heads/t/alpha');
      if (git(seed, 'branch', '--list', 't/alpha')) git(seed, 'branch', '-q', '-D', 't/alpha');
    }
    painted.length = 0;
    intervals[0].fn();
    await until(() => painted.some((p) => !p.includes('Alpha \x1b[33m') && p.includes('✓\x1b[39m\x1b[7m Beta')));
    const lines = await screen();
    expect(lines.slice(2, 3)).toEqual(['«✓ Beta ⎇                                   »   ✓ Alpha']);
  });

  it('an edit not committed that origin also made is merged card by card over the rebase, and nothing left unmerged', async () => {
    // Here, an edit of another program's (a ticket filed by hand): delta on top of Review, gamma out.
    git(other, 'pull', '-q', '--rebase');
    await until(() => git(kanban, 'rev-parse', 'HEAD') === git(root, '--git-dir', origin, 'rev-parse', 'kanban'));
    writeFileSync(join(kanban, 'lists', 'review'), 'delta\nbeta\n');
    // There, epsilon on top of Review: the same line.
    writeFileSync(join(other, 'lists', 'review'), 'epsilon\nbeta\ngamma\n');
    git(other, 'commit', '-q', '-am', 'order');
    git(other, 'push', '-q', 'origin', 'kanban');
    const stashes = git(kanban, 'stash', 'list');
    intervals[0].fn();
    await until(() => git(kanban, 'rev-parse', 'HEAD') === git(root, '--git-dir', origin, 'rev-parse', 'kanban'));
    await until(async () => (await held()).includes('review:delta,epsilon,beta '));
    expect([git(kanban, 'diff', '--name-only', '--diff-filter=U'), git(kanban, 'stash', 'list')]).toEqual(['', stashes]);
    expect(await held()).toBe('inbox: review:delta,epsilon,beta done:alpha');
  });

  it('a ticket\'s text edited here and there: origin\'s kept, this one\'s left in the stash, and the board says so', async () => {
    git(other, 'pull', '-q', '--rebase');
    writeFileSync(join(kanban, 'tickets', 'beta.md'), '# Beta, here\n');
    writeFileSync(join(other, 'tickets', 'beta.md'), '# Beta, there\n');
    git(other, 'commit', '-q', '-am', 'tickets');
    git(other, 'push', '-q', 'origin', 'kanban');
    painted.length = 0;
    intervals[0].fn();
    await until(() => painted.some((p) => p.includes('in git stash')));
    const said = painted.map((p) => marked(p).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')).find((p) => p.includes('in git stash'));
    expect(said).toMatch(/sync: origin's kept, this edit in git stash [0-9a-f]{7}: tickets\/beta\.md/);
    const kept = said.match(/git stash ([0-9a-f]{7})/)[1];
    expect([git(kanban, 'diff', '--name-only', '--diff-filter=U'), git(kanban, 'show', 'HEAD:tickets/beta.md'), git(kanban, 'show', `${kept}:tickets/beta.md`)])
      .toEqual(['', '# Beta, there', '# Beta, here']);
  });

  it('a path left unmerged is said, and never rebased over', async () => {
    const blob = git(kanban, 'hash-object', '-w', join(kanban, 'tickets', 'alpha.md'));
    execFileSync('git', ['update-index', '--index-info'], { cwd: kanban, input: `0 ${'0'.repeat(40)}\ttickets/alpha.md\n100644 ${blob} 2\ttickets/alpha.md\n100644 ${blob} 3\ttickets/alpha.md\n` });
    const head = git(kanban, 'rev-parse', 'HEAD');
    painted.length = 0;
    intervals[0].fn();
    await until(() => painted.some((p) => p.includes('unmerged in')));
    const said = painted.map((p) => marked(p).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')).find((p) => p.includes('unmerged in'));
    expect(said).toContain('sync: unmerged in the board: tickets/alpha.md; resolve them');
    expect(git(kanban, 'rev-parse', 'HEAD')).toBe(head);
    git(kanban, 'reset', '-q', '--', 'tickets/alpha.md');
  });

  it('a slug gone beyond kanban, which a rename can\'t follow: a t/<slug> branch, here or on origin, or a line of main\'s kanban/landed', async () => {
    const [main] = host.roots;
    const escaped = async (slug) => (await host.send(main, { id: '1', op: { 'escaped!': slug }, ty: 'Text', to: './model/sync', fr: 'c' })).re;
    git(kanban, 'branch', 't/alpha');
    // Zeta's branch is origin's, fetched: a sync's poll beside the case fetches t/* with --prune,
    // and drops a remote ref origin hasn't.
    git(seed, 'push', '-q', 'origin', 'HEAD:refs/heads/t/zeta');
    git(kanban, 'fetch', '-q', 'origin', '+refs/heads/t/zeta:refs/remotes/origin/t/zeta');
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: kanban, input: 'epsilon\n' }).toString().trim();
    const inner = execFileSync('git', ['mktree'], { cwd: kanban, input: `100644 blob ${blob}\tlanded\n` }).toString().trim();
    const tree = execFileSync('git', ['mktree'], { cwd: kanban, input: `040000 tree ${inner}\tkanban\n` }).toString().trim();
    git(kanban, 'update-ref', 'refs/heads/main', git(kanban, 'commit-tree', tree, '-m', 'main'));
    expect(await escaped('alpha')).toBe('a branch');
    expect(await escaped('zeta')).toBe('a branch');
    expect(await escaped('epsilon')).toBe('landed');
    expect(await escaped('delta')).toBe('');
    git(kanban, 'branch', '-D', 't/alpha');
    git(seed, 'push', '-q', 'origin', ':refs/heads/t/zeta');
    git(kanban, 'update-ref', '-d', 'refs/remotes/origin/t/zeta');
    git(kanban, 'update-ref', '-d', 'refs/heads/main');
  });

  it('a slug gone beyond kanban on the remote its .config.yml names, which origin hasn\'t', async () => {
    const [main] = host.roots;
    const escaped = async (slug) => (await host.send(main, { id: '1', op: { 'escaped!': slug }, ty: 'Text', to: './model/sync', fr: 'c' })).re;
    git(kanban, 'remote', 'add', 'hub', origin);
    writeFileSync(join(kanban, '.config.yml'), 'remote: hub\n');
    try {
      intervals[0].fn();
      // The poll's fetch of hub's main and t/*, the sync's last, done before they're set here.
      await until(() => { try { git(kanban, 'rev-parse', '-q', '--verify', 'refs/remotes/hub/main'); return true; } catch { return false; } });
      // Eta's branch and theta's landing are hub's alone, as last fetched.
      git(kanban, 'update-ref', 'refs/remotes/hub/t/eta', git(kanban, 'rev-parse', 'HEAD'));
      const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: kanban, input: 'theta\n' }).toString().trim();
      const inner = execFileSync('git', ['mktree'], { cwd: kanban, input: `100644 blob ${blob}\tlanded\n` }).toString().trim();
      const tree = execFileSync('git', ['mktree'], { cwd: kanban, input: `040000 tree ${inner}\tkanban\n` }).toString().trim();
      git(kanban, 'update-ref', 'refs/remotes/hub/main', git(kanban, 'commit-tree', tree, '-m', 'main'));
      expect(await escaped('eta')).toBe('a branch');
      expect(await escaped('theta')).toBe('landed');
    } finally {
      git(kanban, 'update-ref', '-d', 'refs/remotes/hub/t/eta');
      git(kanban, 'update-ref', '-d', 'refs/remotes/hub/main');
      rmSync(join(kanban, '.config.yml'));
      git(kanban, 'remote', 'remove', 'hub');
    }
  });

  it('syncs with the remote and branch its .config.yml names, and says a line of any other shape, or another key', async () => {
    git(kanban, 'remote', 'add', 'hub', origin);
    writeFileSync(join(kanban, '.config.yml'), '# where it syncs\nremote: hub   # the clone\'s other name\n\nbranch: "kanban"\n');
    const before = git(root, '--git-dir', origin, 'rev-parse', 'kanban');
    await key(' ');
    await key('\x1b[D');
    await key('\r');
    await until(() => git(root, '--git-dir', origin, 'rev-parse', 'kanban') !== before);
    expect(git(kanban, 'rev-parse', 'refs/remotes/hub/kanban')).toBe(git(root, '--git-dir', origin, 'rev-parse', 'kanban'));
    expect(git(root, '--git-dir', origin, 'log', '-1', '--format=%s', 'kanban')).toBe('order');
    writeFileSync(join(kanban, '.config.yml'), 'remote: hub\nbranch kanban\n');
    painted.length = 0;
    intervals[0].fn();
    await until(() => painted.some((p) => p.includes('.config.yml')));
    const said = painted.map((p) => marked(p).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')).find((p) => p.includes('.config.yml'));
    expect(said).toContain('sync: .config.yml line 2 is no `key: value`');
    writeFileSync(join(kanban, '.config.yml'), 'remote: hub\nbrnach: kanban\n');
    painted.length = 0;
    intervals[0].fn();
    await until(() => painted.some((p) => p.includes('brnach')));
    const named = painted.map((p) => marked(p).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')).find((p) => p.includes('brnach'));
    expect(named).toContain('sync: .config.yml line 2 names `brnach`: it knows remote and branch');
    rmSync(join(kanban, '.config.yml'));
    git(kanban, 'remote', 'remove', 'hub');
  });

  it('q waits for the last sync, and leaves only its failure on the screen', async () => {
    git(kanban, 'remote', 'set-url', 'origin', join(root, 'nowhere.git'));
    await key(' ');
    await key('\x1b[D');
    await key('\r');
    written.length = 0;
    stdin.emit('data', 'q');
    await until(() => exits.length > 0);
    const out = written.join('');
    expect(out).toContain('syncing order…\r\x1b[K');
    expect(out.slice(out.indexOf('syncing order…'))).toMatch(/^syncing order…\r\x1b\[Ksync: .+\n$/);
    expect(exits).toEqual([0]);
  });
});
