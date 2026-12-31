import { execFileSync } from 'child_process';
import { appendFileSync, cpSync, mkdtempSync, mkdirSync, symlinkSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// The board's print (kanban/bv/view/print.bv), `wire run kanban/bv --print [status…]`: the board as
// text on stdout, then the end. Over a .kanban of its own, this station named by BREVITY_STATION.
// On every target: the board is the largest Brevity program, and building it (each target's
// compiler, `erlc` and `cargo`, after codegen) and running its print is how the suite sees a
// compiler change break it. Its builds are kept beside this file (`.wire-build`, ignored), and
// cargo's dependencies stay built there. Its binaries are kept in the rust cache too, every
// worktree's (wire/kept_builds.mjs, src/build_root.js): one is built again only when its code or its toolchain has
// changed, and a new worktree builds none whose code it hasn't changed.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-print-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
const tickets = join(root, '.kanban', 'tickets');
const claims = join(root, '.kanban', 'claims');
for (const d of [app, lists, tickets, claims]) mkdirSync(d, { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.wire-build|\.scratch/.test(src) });
const builds = join(bv, '__tests__', '.wire-build');
mkdirSync(builds, { recursive: true });
symlinkSync(builds, join(app, '.wire-build'));
writeFileSync(join(root, '.kanban', 'columns'), 'inbox   Inbox\nactive  Active\nreview  Review\n');
writeFileSync(join(lists, 'inbox'), 'alpha\ngone\n');
writeFileSync(join(lists, 'active'), 'beta\n');
writeFileSync(join(lists, 'review'), 'gamma\nepsilon\n');
// Paused and waiting on a landing, and a parent: of its children, one with no ticket; blocked on
// the user's input.
writeFileSync(join(tickets, 'alpha.md'), '---\nafter: gamma\nblocked: paused\nchildren: beta, gone\n---\n# Alpha\n');
writeFileSync(join(tickets, 'beta.md'), '---\nblocked: design\n---\n# Beta\n');
writeFileSync(join(tickets, 'gamma.md'), '# Gamma\n\n## Rejected 2026-12-02\n\nwhy\n');
// Assigned, and claimed by none: its station's handle.
writeFileSync(join(tickets, 'delta.md'), '---\ncreated: 2026-12-01\nassigned: Chriss-Mac-mini\n---\n# Delta\n');
// A title as written: a lone `\\`, a pair, and `#<`.
writeFileSync(join(tickets, 'epsilon.md'), '# Epsilon `\\`, `\\\\` and #< as written\n');
writeFileSync(join(claims, 'beta'), 'station: Christophers-MacBook-Pro-3\nsince: 2026-12-02T10:00:00.000Z\nlast: 2026-12-02T10:00:00.000Z\n');
writeFileSync(join(claims, 'gamma'), 'station: Chriss-Mac-mini\nsince: 2026-12-02T10:00:00.000Z\nlast: 2026-12-02T10:00:00.000Z\n');
// Work kept on a ticket: delta's branch, alpha's worktree (its branch `t/alpha`).
const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('commit', '-q', '--allow-empty', '-m', 'one');
git('branch', 't/delta');
git('worktree', 'add', '-q', join(root, 'alpha-tree'), '-b', 't/alpha');
// The board with a function that doesn't compile: it replies an empty list, of no element type.
const broken = join(root, 'broken');
cpSync(join(bv, '..', 'station.mjs'), join(broken, 'kanban', 'station.mjs'));
cpSync(bv, join(broken, 'kanban', 'bv'), { recursive: true, filter: (src) => !/__tests__|\.wire-build|\.scratch/.test(src) });
appendFileSync(join(broken, 'kanban', 'bv', '__main__.bv'), '\n@brokenForTest = { return [] }\n');

// The app run with these args, on a target: what it writes, and how it ends. Its host closes
// as it ends; the erlang VM and the rust processes exit before the file's end. A board that
// doesn't build fails the run, with its error.
const closing = [];
const run = (args, target, at = root) => new Promise((resolve, reject) => {
  let out = '';
  let host;
  const proc = {
    env: { BREVITY_STATION: 'Christophers-MacBook-Pro-3' },
    stdout: { write: (s) => { out += s; return true; } },
    on() {},
    exit: (code) => { closing.push(host.then((h) => h.close())); resolve({ out, code }); },
  };
  host = start([appOf('kanban/bv', { root: at })], { process: proc, args, target });
  host.catch(reject);
});

afterAll(async () => {
  await Promise.all(closing);
  rmSync(root, { recursive: true, force: true });
});

// A run on a target with none of the board's binaries kept builds them: on rust, minutes.
const BUILD = 900000;

describe.each(['js', 'erlang', 'rust'])('the board\'s print, on %s', (target) => {
  it('writes every column, its name, its status and its count, then a line per card (what it waits on marked), and ends', async () => {
    expect(await run([join(root, '.kanban'), '--print'], target)).toEqual({
      code: 0,
      out: [
        // Inbox: the tickets no other list holds, newest first, then any its list names
        // with no ticket file.
        '## Inbox (inbox, 3)',
        '- Delta  [delta] [mini] ⎇',
        '- Alpha  [alpha] !paused !after ⎇ (0/2)',
        '- gone  (not found here: no ticket file in this checkout)  [gone]',
        '',
        '## Active (active, 1)',
        '* Beta  [beta] [pro3] !blocked',
        '',
        '## Review (review, 2)',
        '- Gamma  [gamma] [mini] !rejected',
        '- Epsilon `\\`, `\\\\` and #< as written  [epsilon]',
        '',
        '',
      ].join('\n'),
    });
  }, BUILD);

  it('writes only the statuses named', async () => {
    expect(await run([join(root, '.kanban'), '--print', 'active', 'review'], target)).toEqual({
      code: 0,
      out: '## Active (active, 1)\n* Beta  [beta] [pro3] !blocked\n\n## Review (review, 2)\n- Gamma  [gamma] [mini] !rejected\n- Epsilon `\\`, `\\\\` and #< as written  [epsilon]\n\n',
    });
  });
});

describe.each(['js', 'erlang', 'rust'])('a board that doesn\'t compile, on %s', (target) => {
  it('fails its run with the compile error, and ends', async () => {
    await expect(run([join(root, '.kanban'), '--print'], target, broken)).rejects.toThrow("__main__.bv: An empty '[]' replied with no declared reply has no element type");
  });
});
