import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// kanban/claim.mjs: stations claim tickets on the kanban branch, and the push decides every
// race. Two stations here are two clones of one origin, each its own .kanban, run as two
// station names.
const CLAIM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'claim.mjs');

let root, origin;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const station = (name) => path.join(root, name);
// A station's name, whatever the checkout's \`kanban.station\` holds: git's environment config
// outranks a repository's own (kanban/station.mjs reads git config first).
const named = (name) => ({ BREVITY_STATION: name, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'kanban.station', GIT_CONFIG_VALUE_0: name });
// Each station's checkout, whose `.worktrees/<slug>` hold its tickets' branches, is its own clone.
const stationEnv = (name) => ({ ...process.env, KANBAN_WORKTREE: station(name), KANBAN_REPO: station(name), ...named(name), CLAUDECODE: '' });
const run = (name, ...args) => spawnSync('node', [CLAIM, ...args], { env: stationEnv(name), encoding: 'utf8' });
const lines = (name, file) => fs.readFileSync(path.join(station(name), file), 'utf8').trim().split('\n').filter(Boolean);
const claimer = (name, slug) => {
  git(station(name), 'pull', '-q', '--rebase', 'origin', 'kanban');
  const f = path.join(station(name), 'claims', slug);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').match(/^station: (.*)$/m)[1] : null;
};

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kanban-claim-')));
  origin = path.join(root, 'origin.git');
  git(root, 'init', '-q', '--bare', '-b', 'kanban', origin);
  const seed = path.join(root, 'seed');
  git(root, 'init', '-q', '-b', 'kanban', seed);
  fs.mkdirSync(path.join(seed, 'tickets'));
  fs.mkdirSync(path.join(seed, 'lists'));
  for (const s of ['x', 'y', 'z']) fs.writeFileSync(path.join(seed, 'tickets', `${s}.md`), `---\ncreated: 2026-12-01\n---\n# ${s}\n`);
  fs.writeFileSync(path.join(seed, 'lists', 'queued'), 'x\ny\nz\n');
  fs.writeFileSync(path.join(seed, 'lists', 'active'), '');
  git(seed, 'add', '-A');
  git(seed, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'seed');
  git(seed, 'remote', 'add', 'origin', origin);
  git(seed, 'push', '-q', 'origin', 'kanban');
  for (const name of ['alpha', 'beta']) {
    git(root, 'clone', '-q', '-b', 'kanban', origin, station(name));
    git(station(name), 'config', 'user.name', name);
    git(station(name), 'config', 'user.email', `${name}@t`);
  }
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('claiming', () => {
  it('a claim moves the ticket to Active and names the station, on origin', () => {
    expect(run('alpha', 'claim', 'y').status).toBe(0);
    expect(claimer('beta', 'y')).toBe('alpha');
    expect(lines('beta', 'lists/active')).toEqual(['y']);
    expect(lines('beta', 'lists/queued')).toEqual(['x', 'z']);
  });

  it('a ticket another station claimed is refused, whoever pulled last', () => {
    run('alpha', 'claim', 'x');
    const r = run('beta', 'claim', 'x');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('kanban: x is claimed by alpha\n');
  });

  it('next takes the top Queued ticket no station claims', () => {
    expect(run('alpha', 'next').stdout).toBe('x\n');
    expect(run('beta', 'next').stdout).toBe('y\n');
    expect(claimer('alpha', 'y')).toBe('beta');
    expect(lines('alpha', 'lists/active')).toEqual(['x', 'y']);
  });

  // A race: beta's hook has alpha claim right after beta commits, so beta's push is refused.
  const raceWith = (slug) => {
    const hook = path.join(station('beta'), '.git', 'hooks', 'post-commit');
    const fired = path.join(root, 'fired');
    fs.writeFileSync(hook, `#!/bin/sh\n[ -f '${fired}' ] && exit 0\ntouch '${fired}'\nKANBAN_WORKTREE='${station('alpha')}' ${Object.entries(named('alpha')).map(([k, v]) => `${k}=${v}`).join(' ')} CLAUDECODE= node '${CLAIM}' claim ${slug}\n`);
    fs.chmodSync(hook, 0o755);
  };

  it('a station claiming names itself in stations, once', () => {
    run('alpha', 'claim', 'x');
    run('alpha', 'claim', 'y');
    run('beta', 'claim', 'z');
    git(station('alpha'), 'pull', '-q', '--rebase', 'origin', 'kanban');
    expect(lines('alpha', 'stations')).toEqual(['alpha', 'beta']);
  });

  it('a ticket assigned to a station, by its name or handle, from any station and in any column, is that station\'s to claim', () => {
    run('beta', 'claim', 'z');
    expect(run('alpha', 'assign', 'x', 'beta').status).toBe(0);
    expect(lines('alpha', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'assigned: beta', '---', '# x']);
    expect(lines('alpha', 'lists/queued')).toEqual(['x', 'y']);
    const r = run('alpha', 'claim', 'x');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('kanban: x is assigned to beta\n');
    expect(run('alpha', 'next').stdout).toBe('y\n');
    expect(run('beta', 'next').stdout).toBe('x\n');
    expect(lines('beta', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'assigned: beta', '---', '# x']);
  });

  it('an assignment names a known station, and - clears it', () => {
    const r = run('alpha', 'assign', 'x', 'gamma');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('kanban: no station \'gamma\'; known: alpha (alph)\n');
    expect(run('alpha', 'assign', 'x', 'alph').status).toBe(0);
    expect(lines('alpha', 'tickets/x.md')).toContain('assigned: alpha');
    expect(run('alpha', 'assign', 'x', '-').status).toBe(0);
    expect(lines('alpha', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', '---', '# x']);
  });

  it('work passes by a Queued ticket assigned to another station', () => {
    run('beta', 'claim', 'x');
    run('beta', 'release', 'x');
    run('alpha', 'assign', 'x', 'beta');
    expect(run('alpha', 'work').stdout).toBe('queued y\n');
    expect(run('beta', 'work').stdout).toBe('queued x\n');
  });

  it('a claim refused at the push is tried again after a pull', () => {
    raceWith('x');
    expect(run('beta', 'claim', 'y').status).toBe(0);
    expect(claimer('alpha', 'x')).toBe('alpha');
    expect(claimer('alpha', 'y')).toBe('beta');
    expect(lines('alpha', 'lists/active')).toEqual(['x', 'y']);
  });

  it('a race for one ticket goes to the push that lands first', () => {
    raceWith('y');
    const r = run('beta', 'claim', 'y');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('kanban: y is claimed by alpha\n');
    expect(claimer('beta', 'y')).toBe('alpha');
    expect(git(station('beta'), 'status', '--short')).toBe('');
  });
});

describe('a git step that meets another writer for a moment', () => {
  it('is tried again: git\'s index lock held briefly doesn\'t stop a claim', async () => {
    const lock = path.join(station('beta'), '.git', 'index.lock');
    fs.writeFileSync(lock, '');
    const { spawn } = await import('child_process');
    const child = spawn('node', [CLAIM, 'claim', 'x'], {
      env: stationEnv('beta'),
    });
    setTimeout(() => fs.rmSync(lock, { force: true }), 300);
    const code = await new Promise(resolve => child.on('exit', resolve));
    expect(code).toBe(0);
    expect(claimer('alpha', 'x')).toBe('beta');
  });
});

describe('a claim\'s life', () => {
  it('touch records activity; release removes it, the ticket to the top of Queued, its assignment kept', () => {
    run('alpha', 'claim', 'y');
    run('alpha', 'assign', 'y', 'alpha');
    const before = fs.readFileSync(path.join(station('alpha'), 'claims', 'y'), 'utf8');
    expect(run('alpha', 'touch', 'y').status).toBe(0);
    expect(fs.readFileSync(path.join(station('alpha'), 'claims', 'y'), 'utf8')).not.toBe(before);
    expect(run('alpha', 'release', 'y').status).toBe(0);
    expect(claimer('beta', 'y')).toBe(null);
    expect(lines('beta', 'lists/active')).toEqual([]);
    expect(lines('beta', 'lists/queued')).toEqual(['y', 'x', 'z']);
    expect(lines('beta', 'tickets/y.md')).toContain('assigned: alpha');
  });

  // A move by hand, as a board or a person makes one: `slug` out of Active into `to`, pushed.
  const moveByHand = (name, slug, to) => {
    const at = station(name);
    const list = (f) => (fs.existsSync(path.join(at, 'lists', f)) ? lines(name, `lists/${f}`) : []);
    fs.writeFileSync(path.join(at, 'lists', 'active'), list('active').filter(s => s !== slug).map(s => `${s}\n`).join(''));
    fs.writeFileSync(path.join(at, 'lists', to), [slug, ...list(to)].map(s => `${s}\n`).join(''));
    git(at, 'add', '-A');
    git(at, 'commit', '-qm', 'order');
    git(at, 'push', '-q', 'origin', 'kanban');
  };

  it('a claim on a ticket moved out of Active and Blocked is void: the next claim releases it', () => {
    run('alpha', 'claim', 'x');
    moveByHand('alpha', 'x', 'review');
    expect(run('beta', 'claim', 'y').status).toBe(0);
    expect(claimer('alpha', 'x')).toBe(null);
    expect(claimer('alpha', 'y')).toBe('beta');
    expect(git(station('alpha'), 'log', '-1', '--format=%s')).toBe('claim: y; release x');
  });

  it('a void claim on a Queued ticket doesn\'t keep next from taking it', () => {
    run('alpha', 'claim', 'x');
    moveByHand('alpha', 'x', 'queued');
    expect(run('beta', 'next').stdout).toBe('x\n');
    expect(claimer('alpha', 'x')).toBe('beta');
  });

  it('a ticket in WIP blocked says why in its front matter, and is set aside: to the top of Queued, its claim released, its assignment kept', () => {
    run('alpha', 'claim', 'x');
    run('alpha', 'assign', 'x', 'alpha');
    expect(run('alpha', 'block', 'x').status).toBe(0);
    expect(lines('alpha', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'assigned: alpha', 'blocked: design', '---', '# x']);
    expect(lines('alpha', 'lists/active')).toEqual([]);
    expect(lines('alpha', 'lists/queued')).toEqual(['x', 'y', 'z']);
    expect(claimer('beta', 'x')).toBe(null);
    expect(run('alpha', 'block', 'x', 'paused').status).toBe(0);
    expect(lines('alpha', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'assigned: alpha', 'blocked: paused', '---', '# x']);
    expect(run('alpha', 'unblock', 'x').status).toBe(0);
    expect(lines('alpha', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'assigned: alpha', '---', '# x']);
  });

  it('a ticket that waits isn\'t claimed: claim refuses it, next passes it by', () => {
    run('alpha', 'block', 'x');
    let r = run('beta', 'claim', 'x');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('kanban: x is blocked (design)\n');
    run('alpha', 'unblock', 'x');
    run('alpha', 'after', 'x', 'z');
    r = run('beta', 'claim', 'x');
    expect(r.stderr).toBe('kanban: x comes after z\n');
    expect(run('beta', 'next').stdout).toBe('y\n');
  });

  it('a ticket in WIP coming after another is set aside too', () => {
    run('alpha', 'claim', 'x');
    expect(run('alpha', 'after', 'x', 'z').status).toBe(0);
    expect(lines('alpha', 'lists/active')).toEqual([]);
    expect(lines('alpha', 'lists/queued')).toEqual(['x', 'y', 'z']);
    expect(claimer('beta', 'x')).toBe(null);
  });

  // A ticket's branch in its worktree, as kanban/work.md makes it: t/<slug> from main, in
  // .worktrees/<slug>, with `commits` on it.
  const worktreeOf = (name, slug, commits) => {
    const at = station(name);
    git(at, 'branch', '-f', 'main', 'HEAD');
    git(at, 'worktree', 'add', '-q', '-b', `t/${slug}`, path.join(at, '.worktrees', slug), 'main');
    for (let i = 0; i < commits; i++) git(path.join(at, '.worktrees', slug), 'commit', '-q', '--allow-empty', '-m', `WIP: ${slug}`);
    return path.join(at, '.worktrees', slug);
  };
  const branches = (name) => git(station(name), 'branch', '--list', 't/*', '--format=%(refname:short)');
  const onOrigin = (branch) => git(root, 'ls-remote', '--heads', origin, branch);

  it('a ticket set aside with no work on its branch loses its worktree and branch', () => {
    run('alpha', 'claim', 'x');
    const wt = worktreeOf('alpha', 'x', 0);
    expect(run('alpha', 'block', 'x').status).toBe(0);
    expect(fs.existsSync(wt)).toBe(false);
    expect(branches('alpha')).toBe('');
    expect(onOrigin('t/x')).toBe('');
  });

  // Begun (\`begin\`), the branch is on origin and named in the ticket from the start.
  it('begun, a ticket has its branch made from main, pushed and named in its front matter', () => {
    run('alpha', 'claim', 'x');
    git(station('alpha'), 'branch', '-f', 'main', 'HEAD');
    const r = run('alpha', 'begin', 'x');
    expect(r.status).toBe(0);
    const wt = path.join(station('alpha'), '.worktrees', 'x');
    expect(r.stdout).toBe(`${wt}\n`);
    expect(git(wt, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('t/x');
    expect(onOrigin('t/x')).toContain('refs/heads/t/x');
    git(station('beta'), 'pull', '-q', '--rebase', 'origin', 'kanban');
    expect(lines('beta', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'branch: t/x', '---', '# x']);
    expect(run('alpha', 'begin', 'x').status).toBe(0);
  });

  it("begun on another station, a ticket's branch is origin's", () => {
    run('alpha', 'claim', 'x');
    worktreeOf('alpha', 'x', 1);
    run('alpha', 'begin', 'x');
    const tip = git(path.join(station('alpha'), '.worktrees', 'x'), 'rev-parse', 'HEAD');
    git(station('beta'), 'pull', '-q', '--rebase', 'origin', 'kanban');
    git(station('beta'), 'branch', '-f', 'main', 'HEAD');
    expect(run('beta', 'begin', 'x').status).toBe(0);
    expect(git(path.join(station('beta'), '.worktrees', 'x'), 'rev-parse', 'HEAD')).toBe(tip);
  });

  it('a ticket begun and set aside with no work loses its branch on origin too, and its name', () => {
    run('alpha', 'claim', 'x');
    git(station('alpha'), 'branch', '-f', 'main', 'HEAD');
    run('alpha', 'begin', 'x');
    expect(run('alpha', 'block', 'x').status).toBe(0);
    expect(onOrigin('t/x')).toBe('');
    git(station('beta'), 'pull', '-q', '--rebase', 'origin', 'kanban');
    expect(lines('beta', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'blocked: design', '---', '# x']);
  });

  it('a ticket set aside with work on its branch has it pushed, its worktree kept; --drop removes it anyway', () => {
    run('alpha', 'claim', 'x');
    const wt = worktreeOf('alpha', 'x', 2);
    expect(run('alpha', 'after', 'x', 'z').status).toBe(0);
    expect(fs.existsSync(wt)).toBe(true);
    expect(onOrigin('t/x')).toContain('refs/heads/t/x');
    expect(lines('alpha', 'lists/queued')).toEqual(['x', 'y', 'z']);
    run('alpha', 'claim', 'y');
    worktreeOf('alpha', 'y', 1);
    expect(run('alpha', 'block', 'y', '--drop').status).toBe(0);
    expect(branches('alpha')).toBe('t/x');
  });

  // A ticket set to Won't Do, or a branch drawn on once its ticket lands (.claude/commands/work.md).
  it("dropped, each ticket's branch goes, here and on origin, and its branch: with it in one push", () => {
    run('alpha', 'claim', 'x');
    git(station('alpha'), 'branch', '-f', 'main', 'HEAD');
    run('alpha', 'begin', 'x');
    git(path.join(station('alpha'), '.worktrees', 'x'), 'commit', '-q', '--allow-empty', '-m', 'WIP: x');
    expect(run('alpha', 'after', 'x', 'z').status).toBe(0);
    run('alpha', 'claim', 'y');
    run('alpha', 'begin', 'y');
    expect(run('alpha', 'release', 'y').status).toBe(0);
    const before = git(origin, 'rev-list', '--count', 'kanban');
    expect(run('alpha', 'dropped', 'x', 'y').status).toBe(0);
    expect(fs.existsSync(path.join(station('alpha'), '.worktrees', 'x'))).toBe(false);
    expect(fs.existsSync(path.join(station('alpha'), '.worktrees', 'y'))).toBe(false);
    expect(branches('alpha')).toBe('');
    expect(onOrigin('t/x')).toBe('');
    expect(onOrigin('t/y')).toBe('');
    expect(Number(git(origin, 'rev-list', '--count', 'kanban'))).toBe(Number(before) + 1);
    git(station('beta'), 'pull', '-q', '--rebase', 'origin', 'kanban');
    expect(lines('beta', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'after: z', '---', '# x']);
    expect(lines('beta', 'tickets/y.md')).toEqual(['---', 'created: 2026-12-01', '---', '# y']);
  });

  it("dropped, a ticket whose worktree holds work not committed keeps its branch", () => {
    run('alpha', 'claim', 'x');
    git(station('alpha'), 'branch', '-f', 'main', 'HEAD');
    run('alpha', 'begin', 'x');
    fs.writeFileSync(path.join(station('alpha'), '.worktrees', 'x', 'f'), 'work');
    expect(run('alpha', 'dropped', 'x').status).toBe(1);
    expect(branches('alpha')).toBe('t/x');
    expect(onOrigin('t/x')).toContain('refs/heads/t/x');
  });

  // Resumed as work.md says, its branch from origin rebased onto main: it no longer fast-forwards
  // origin's, and the park still pushes it.
  it('a ticket whose branch was rebased since it was pushed is set aside, its branch on origin replaced', () => {
    run('alpha', 'claim', 'x');
    const wt = worktreeOf('alpha', 'x', 1);
    expect(run('alpha', 'block', 'x', 'paused').status).toBe(0);
    expect(onOrigin('t/x')).toContain('refs/heads/t/x');
    run('alpha', 'unblock', 'x');
    expect(run('alpha', 'claim', 'x').status).toBe(0);
    expect(lines('alpha', 'lists/active')).toEqual(['x']);
    git(wt, 'commit', '-q', '--amend', '--allow-empty', '-m', 'WIP: x, rebased');
    const head = git(wt, 'rev-parse', 'HEAD');
    const r = run('alpha', 'block', 'x');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(onOrigin('t/x')).toContain(head);
    expect(lines('alpha', 'lists/queued')[0]).toBe('x');
  });

  it('a ticket whose worktree holds work not committed isn\'t set aside', () => {
    run('alpha', 'claim', 'x');
    const wt = worktreeOf('alpha', 'x', 1);
    fs.writeFileSync(path.join(wt, 'half.txt'), 'half\n');
    const r = run('alpha', 'block', 'x');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('kanban: x\'s worktree has work not committed; commit it (WIP: x) or discard it first\n');
    expect(lines('alpha', 'lists/active')).toEqual(['x']);
    expect(lines('alpha', 'tickets/x.md')).not.toContain('blocked: design');
  });

  it('a ticket is blocked for design or paused, nothing else', () => {
    const r = run('alpha', 'block', 'x', 'later');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe("kanban: a ticket is blocked for design or paused, not 'later'\n");
  });

  it('a ticket readied for review is no longer blocked', () => {
    run('alpha', 'claim', 'x');
    run('alpha', 'block', 'x');
    expect(run('alpha', 'review', 'x').status).toBe(0);
    expect(lines('alpha', 'tickets/x.md')).not.toContain('blocked: design');
  });

  it('a ticket names the tickets it waits on landing, each once', () => {
    expect(run('alpha', 'after', 'x', 'y').status).toBe(0);
    expect(run('alpha', 'after', 'x', 'z', 'y').status).toBe(0);
    expect(lines('alpha', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'after: y, z', '---', '# x']);
  });

  it('another station\'s claim is not released', () => {
    run('alpha', 'claim', 'x');
    const r = run('beta', 'release', 'x');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('kanban: x is claimed by alpha, not beta\n');
  });
});

// Landing and refreshing claim a ticket as working one does, its list unchanged (`work: land` or
// `work: refresh` in the claim): a landing claim on any Accepted ticket holds the one landing
// slot; a refresh claim holds its ticket in Review alone. .claude/commands/work.md, the work order.
describe('landing and refresh claims', () => {
  // `lists` written and pushed from `name`'s station, as a board's move would.
  const setLists = (name, lists) => {
    const at = station(name);
    git(at, 'pull', '-q', '--rebase', 'origin', 'kanban');
    for (const [status, slugs] of Object.entries(lists)) fs.writeFileSync(path.join(at, 'lists', status), slugs.map(s => `${s}\n`).join(''));
    git(at, 'add', '-A');
    git(at, 'commit', '-qm', 'order');
    git(at, 'push', '-q', 'origin', 'kanban');
  };

  it('a landing claim holds the one slot: no other station claims an Accepted ticket to land it', () => {
    setLists('alpha', { queued: ['z'], accepted: ['x', 'y'] });
    expect(run('alpha', 'land', 'x').status).toBe(0);
    const r = run('beta', 'land', 'y');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('kanban: x is claimed by alpha to land\n');
    expect(claimer('beta', 'x')).toBe('alpha');
    expect(lines('beta', 'lists/accepted')).toEqual(['x', 'y']);
    expect(fs.readFileSync(path.join(station('beta'), 'claims', 'x'), 'utf8')).toMatch(/^work: land$/m);
  });

  it('a landing claim quiet 30 minutes is taken over', () => {
    setLists('alpha', { queued: ['z'], accepted: ['x', 'y'] });
    const at = station('alpha');
    fs.mkdirSync(path.join(at, 'claims'), { recursive: true });
    fs.writeFileSync(path.join(at, 'claims', 'x'), `station: alpha\nwork: land\nsince: 2026-12-01T00:00:00.000Z\nlast: ${new Date(Date.now() - 31 * 60000).toISOString()}\n`);
    git(at, 'add', '-A');
    git(at, 'commit', '-qm', 'land: x');
    git(at, 'push', '-q', 'origin', 'kanban');
    const r = run('beta', 'land', 'y');
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/^kanban: taking over x from alpha, quiet since /);
    expect(claimer('alpha', 'x')).toBe(null);
    expect(claimer('alpha', 'y')).toBe('beta');
  });

  it('a refresh claim is its ticket\'s alone, and holds in Review', () => {
    setLists('alpha', { queued: ['z'], review: ['x', 'y'] });
    expect(run('alpha', 'refresh', 'x').status).toBe(0);
    expect(run('beta', 'refresh', 'x').status).toBe(2);
    expect(run('beta', 'refresh', 'y').status).toBe(0);
    expect(run('beta', 'claim', 'z').status).toBe(0);
    expect(claimer('alpha', 'x')).toBe('alpha');
    expect(claimer('alpha', 'y')).toBe('beta');
  });

  it('a refresh claim released leaves its ticket in Review', () => {
    setLists('alpha', { queued: ['z'], review: ['x', 'y'] });
    run('alpha', 'refresh', 'x');
    expect(run('alpha', 'release', 'x').status).toBe(0);
    expect(claimer('beta', 'x')).toBe(null);
    expect(lines('beta', 'lists/review')).toEqual(['x', 'y']);
    expect(lines('beta', 'lists/queued')).toEqual(['z']);
  });

  it('a landing claim drops every refresh claim, and none is taken while it holds', () => {
    setLists('alpha', { queued: ['z'], accepted: ['x'], review: ['y', 'z'] });
    run('alpha', 'refresh', 'y');
    run('beta', 'refresh', 'z');
    expect(run('beta', 'land', 'x').status).toBe(0);
    expect(git(station('beta'), 'log', '-1', '--format=%s')).toBe('land: x; drop the refresh of y z');
    expect(claimer('alpha', 'y')).toBe(null);
    expect(claimer('alpha', 'z')).toBe(null);
    const r = run('alpha', 'refresh', 'y');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('kanban: x is claimed by beta to land\n');
  });

  // Origin's board changed once, right after the next push reaches it, as a board app writing its
  // older claims over it would: `script` (sh) given GIT_DIR and an index of its own.
  const onNextPush = (script) => {
    const hook = path.join(origin, 'hooks', 'post-receive');
    const once = path.join(root, 'hooked');
    fs.writeFileSync(hook, `#!/bin/sh
[ -e '${once}' ] && exit 0
touch '${once}'
export GIT_DIR='${origin}' GIT_INDEX_FILE='${path.join(root, 'hook-index')}'
git read-tree kanban
${script}
c=$(git -c user.name=t -c user.email=t@t commit-tree "$(git write-tree)" -p kanban -m order)
git update-ref refs/heads/kanban "$c"
`, { mode: 0o755 });
  };

  it('a claim written over on origin right after its push is noticed, and made again', () => {
    setLists('alpha', { queued: ['z'], accepted: ['x'] });
    onNextPush("printf '0 0000000000000000000000000000000000000000\\tclaims/x\\n' | git update-index --index-info");
    const r = run('alpha', 'land', 'x');
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('kanban: x: the land claim isn\'t on origin as pushed; trying again\n');
    expect(claimer('beta', 'x')).toBe('alpha');
    expect(git(station('beta'), 'log', '-3', '--format=%s')).toBe('land: x\norder\nland: x');
  });

  it('of two landing claims pushed at once, the one claimed first lands: the other gives way', () => {
    setLists('alpha', { queued: ['z'], accepted: ['x', 'y'] });
    const earlier = new Date(Date.now() - 60000).toISOString();
    const blob = `station: beta\nwork: land\nsince: ${earlier}\nlast: ${earlier}\n`;
    onNextPush(`git update-index --add --cacheinfo 100644,$(printf '${blob.replace(/\n/g, '\\n')}' | git hash-object -w --stdin),claims/y`);
    const r = run('alpha', 'land', 'x');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('kanban: x: the land claim isn\'t on origin as pushed; trying again\nkanban: y is claimed by beta to land\n');
    expect(claimer('beta', 'x')).toBe(null);
    expect(claimer('beta', 'y')).toBe('beta');
    expect(git(station('beta'), 'log', '-1', '--format=%s')).toBe('land: x; give way to beta');
  });

  it('is refused for a ticket outside the list it works in', () => {
    const r = run('alpha', 'land', 'x');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('kanban: x is in queued, not accepted\n');
  });

  it('a refresh claim on a ticket moved out of Review is void', () => {
    setLists('alpha', { queued: ['y', 'z'], review: ['x'] });
    run('alpha', 'refresh', 'x');
    setLists('alpha', { accepted: ['x'], review: [] });
    expect(run('beta', 'land', 'x').status).toBe(0);
    expect(git(station('beta'), 'log', '-1', '--format=%s')).toBe('land: x');
    expect(fs.readFileSync(path.join(station('beta'), 'claims', 'x'), 'utf8')).toMatch(/^station: beta$/m);
  });

  it('a landing clears its assignment', () => {
    run('alpha', 'assign', 'y', 'alpha');
    setLists('alpha', { queued: ['x', 'z'], accepted: ['y'] });
    run('alpha', 'land', 'y');
    expect(run('alpha', 'landed', 'y', '--commit', 'abc1234').status).toBe(0);
    expect(lines('alpha', 'tickets/y.md')).not.toContain('assigned: alpha');
  });

  it('a landing clears its slug from each ticket waiting on it, and only its own', () => {
    run('alpha', 'after', 'x', 'y', 'z');
    run('alpha', 'after', 'z', 'y');
    setLists('alpha', { queued: ['x', 'z'], accepted: ['y'] });
    run('alpha', 'land', 'y');
    expect(run('alpha', 'landed', 'y', '--commit', 'abc1234').status).toBe(0);
    git(station('beta'), 'pull', '-q', '--rebase', 'origin', 'kanban');
    expect(lines('beta', 'tickets/x.md')).toEqual(['---', 'created: 2026-12-01', 'after: z', '---', '# x']);
    expect(lines('beta', 'tickets/z.md')).toEqual(['---', 'created: 2026-12-01', '---', '# z']);
  });

  it('the landing\'s note removes the landing claim', () => {
    setLists('alpha', { queued: ['y', 'z'], accepted: ['x'] });
    run('alpha', 'land', 'x');
    expect(run('alpha', 'landed', 'x', '--commit', 'abc1234').status).toBe(0);
    expect(claimer('beta', 'x')).toBe(null);
    expect(lines('beta', 'lists/done')).toEqual(['x']);
  });

  // `work`: the next thing this station does, in work.md's order. Land first, then its Active
  // ticket, then its Blocked ones and Queued's top, and a refresh only when there's none of those
  // (no origin main here: no ticket in Review is behind it).
  it('work: land, while the slot is free or this station\'s', () => {
    setLists('alpha', { queued: ['z'], accepted: ['x', 'y'] });
    expect(run('beta', 'work').stdout).toBe('land x\n');
    run('alpha', 'land', 'y');
    expect(run('alpha', 'work').stdout).toBe('land y\n');
    expect(run('beta', 'work').stdout).toBe('queued z\n');
  });

  it('work: no refresh while a ticket is Accepted, its landing to move main', () => {
    const seed = path.join(root, 'seed');
    const commit = (m) => git(seed, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', m);
    git(seed, 'checkout', '-q', '--orphan', 'main');
    commit('a');
    git(seed, 'branch', 't/w');
    commit('b');
    git(seed, 'push', '-q', 'origin', 'main', 't/w');
    setLists('alpha', { queued: [], review: ['w'] });
    expect(run('beta', 'work').stdout).toBe('refresh w\n');
    setLists('alpha', { accepted: ['x'] });
    run('alpha', 'land', 'x');
    expect(run('beta', 'work').stdout).toBe('');
  });

  it('work: a ticket in Queued that waits on nothing before a refresh, the refresh once Queued has none', () => {
    const seed = path.join(root, 'seed');
    const commit = (m) => git(seed, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', m);
    git(seed, 'checkout', '-q', '--orphan', 'main');
    commit('a');
    git(seed, 'branch', 't/w');
    commit('b');
    git(seed, 'push', '-q', 'origin', 'main', 't/w');
    setLists('alpha', { queued: ['z'], review: ['w'] });
    expect(run('beta', 'work').stdout).toBe('queued z\n');
    setLists('alpha', { queued: [] });
    expect(run('beta', 'work').stdout).toBe('refresh w\n');
  });

  it('work: this station\'s WIP ticket, else the top of Queued that waits on nothing', () => {
    run('alpha', 'claim', 'x');
    expect(run('alpha', 'work').stdout).toBe('resume x\n');
    expect(run('beta', 'work').stdout).toBe('queued y\n');
    run('alpha', 'block', 'x');
    expect(run('alpha', 'work').stdout).toBe('queued y\n');
    run('alpha', 'unblock', 'x');
    expect(run('alpha', 'work').stdout).toBe('queued x\n');
    run('alpha', 'after', 'x', 'z');
    expect(run('alpha', 'work').stdout).toBe('queued y\n');
    setLists('alpha', { queued: [] , active: []});
    expect(run('beta', 'work').stdout).toBe('');
  });
});

// A landed ticket's open rejection is answered by its commit; so is that of each rejected
// ticket the landing answers, which goes back to Review with it
// (notes/rejection-comments-2026-12-02.md). Each case rejects a ticket on origin first, as the
// board does: its line in reJected, its reason in the ticket.
describe('review answers rejections', () => {
  const rejected = '---\ncreated: 2026-12-01\n---\n# y\n\n## Rejected 2026-12-02\n\nwrong column\n';
  beforeEach(() => {
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'tickets', 'y.md'), rejected);
    fs.writeFileSync(path.join(a, 'lists', 'queued'), 'x\nz\n');
    fs.writeFileSync(path.join(a, 'lists', 'rejected'), 'y\n');
    git(a, 'add', '-A');
    git(a, 'commit', '-qm', 'reject y');
    git(a, 'push', '-q', 'origin', 'kanban');
  });
  const ticketOn = (name, slug) => {
    git(station(name), 'pull', '-q', '--rebase', 'origin', 'kanban');
    return fs.readFileSync(path.join(station(name), 'tickets', `${slug}.md`), 'utf8');
  };

  it('a ticket reopened and landed again answers its own', () => {
    expect(run('beta', 'review', 'y', '--commit', 'abc1234').status).toBe(0);
    expect(ticketOn('alpha', 'y')).toBe(`${rejected}\nAnswered by abc1234 (y).\n`);
    expect(lines('alpha', 'lists/review')).toEqual(['y']);
    expect(lines('alpha', 'lists/rejected')).toEqual([]);
  });

  it('a fix --answers the ticket it fixes, which goes back to Review with it', () => {
    expect(run('beta', 'review', 'x', '--commit', 'abc1234', '--answers', 'y').status).toBe(0);
    expect(ticketOn('alpha', 'y')).toBe(`${rejected}\nAnswered by abc1234 (x).\n`);
    expect(ticketOn('alpha', 'x')).toBe('---\ncreated: 2026-12-01\n---\n# x\n');
    expect(lines('alpha', 'lists/review')).toEqual(['x', 'y']);
    expect(lines('alpha', 'lists/rejected')).toEqual([]);
    expect(lines('alpha', 'lists/queued')).toEqual(['z']);
  });

  it('an answered rejection is answered once', () => {
    run('beta', 'review', 'y', '--commit', 'abc1234');
    run('beta', 'review', 'y', '--commit', 'def5678');
    expect(ticketOn('alpha', 'y')).toBe(`${rejected}\nAnswered by abc1234 (y).\n`);
  });
});

// A ticket in Review takes its branch in its front matter, and a landed one its commit's page on
// github.com, the repository origin's (kanban/README.md); a later landing's replaces it. Here
// beta's origin is a github.com URL git reads as the bare origin.
describe('review links the work', () => {
  const sha = () => git(station('beta'), 'rev-parse', 'HEAD');
  const ticketOn = (name, slug) => {
    git(station(name), 'pull', '-q', '--rebase', 'origin', 'kanban');
    return fs.readFileSync(path.join(station(name), 'tickets', `${slug}.md`), 'utf8');
  };
  beforeEach(() => {
    git(station('beta'), 'config', 'remote.origin.url', 'git@github.com:o/r.git');
    git(station('beta'), 'config', `url.${origin}.insteadOf`, 'git@github.com:o/r.git');
  });

  it("writes the commit's full sha, in the front matter, for the ticket and each it answers", () => {
    const link = `https://github.com/o/r/commit/${sha()}`;
    expect(run('beta', 'review', 'x', '--commit', sha().slice(0, 7), '--answers', 'y').status).toBe(0);
    expect(ticketOn('alpha', 'x')).toBe(`---\ncreated: 2026-12-01\ncommit: ${link}\n---\n# x\n`);
    expect(ticketOn('alpha', 'y')).toBe(`---\ncreated: 2026-12-01\ncommit: ${link}\n---\n# y\n`);
  });

  it("a later landing's link replaces it", () => {
    run('beta', 'review', 'x', '--commit', 'abc1234');
    run('beta', 'review', 'x', '--commit', 'def5678');
    expect(ticketOn('alpha', 'x')).toBe('---\ncreated: 2026-12-01\ncommit: https://github.com/o/r/commit/def5678\n---\n# x\n');
  });

  it('a ticket with no front matter takes one', () => {
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'tickets', 'z.md'), '# z\n');
    git(a, 'commit', '-qam', 'z');
    git(a, 'push', '-q', 'origin', 'kanban');
    run('beta', 'review', 'z', '--commit', 'abc1234');
    expect(ticketOn('alpha', 'z')).toBe('---\ncommit: https://github.com/o/r/commit/abc1234\n---\n# z\n');
  });

  // Not landed: its work is on its branch, t/<slug>, on origin, until a landing replaces it.
  const pushBranch = (slug) => git(station('alpha'), 'push', '-q', 'origin', `kanban:refs/heads/t/${slug}`);

  it('without a commit, names the branch, for the ticket and each it answers', () => {
    pushBranch('x');
    expect(run('beta', 'review', 'x', '--answers', 'y').status).toBe(0);
    expect(ticketOn('alpha', 'x')).toBe('---\ncreated: 2026-12-01\nbranch: t/x\n---\n# x\n');
    expect(ticketOn('alpha', 'y')).toBe('---\ncreated: 2026-12-01\nbranch: t/x\n---\n# y\n');
  });

  it("a branch's page in a commit goes as the branch is named", () => {
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'tickets', 'x.md'), '---\ncommit: https://github.com/o/r/compare/main...t/x\n---\n# x\n');
    git(a, 'commit', '-qam', 'x linked');
    git(a, 'push', '-q', 'origin', 'kanban');
    pushBranch('x');
    run('beta', 'review', 'x');
    expect(ticketOn('alpha', 'x')).toBe('---\nbranch: t/x\n---\n# x\n');
  });

  // A rejected ticket reopened keeps its landing commit beside its branch.
  it("a landing commit stays beside the branch", () => {
    run('beta', 'review', 'x', '--commit', 'abc1234');
    pushBranch('x');
    run('beta', 'review', 'x');
    expect(ticketOn('alpha', 'x')).toBe('---\ncreated: 2026-12-01\ncommit: https://github.com/o/r/commit/abc1234\nbranch: t/x\n---\n# x\n');
  });

  it('a ticket with no branch on origin, a child on its parent\'s, names none', () => {
    run('beta', 'review', 'x');
    expect(ticketOn('alpha', 'x')).toBe('---\ncreated: 2026-12-01\n---\n# x\n');
  });

  it("a landing's link replaces the branch", () => {
    pushBranch('x');
    run('beta', 'review', 'x');
    run('beta', 'landed', 'x', '--commit', 'abc1234');
    expect(ticketOn('alpha', 'x')).toBe('---\ncreated: 2026-12-01\ncommit: https://github.com/o/r/commit/abc1234\n---\n# x\n');
  });
});

// An Accepted ticket landed (kanban/land.mjs) has its landing noted: the commit's link, its
// rejection answered, and a move to Done. `accepted` lists the Accepted tickets to land, and
// moves those already on main to Done.
describe('an Accepted ticket landed', () => {
  const ticketOn = (name, slug) => {
    git(station(name), 'pull', '-q', '--rebase', 'origin', 'kanban');
    return fs.readFileSync(path.join(station(name), 'tickets', `${slug}.md`), 'utf8');
  };
  beforeEach(() => {
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'lists', 'queued'), 'z\n');
    fs.writeFileSync(path.join(a, 'lists', 'accepted'), 'x\ny\n');
    git(a, 'add', '-A');
    git(a, 'commit', '-qm', 'accept x y');
    git(a, 'push', '-q', 'origin', 'kanban');
  });

  // Beta's origin is a github.com URL git reads as the bare origin, as above.
  beforeEach(() => {
    git(station('beta'), 'config', 'remote.origin.url', 'git@github.com:o/r.git');
    git(station('beta'), 'config', `url.${origin}.insteadOf`, 'git@github.com:o/r.git');
  });

  it('takes its commit in its front matter, and moves to the top of Done', () => {
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'lists', 'done'), 'w\n');
    git(a, 'add', '-A');
    git(a, 'commit', '-qm', 'w done');
    git(a, 'push', '-q', 'origin', 'kanban');
    expect(run('beta', 'landed', 'x', '--commit', 'abc1234').status).toBe(0);
    expect(ticketOn('alpha', 'x')).toBe('---\ncreated: 2026-12-01\ncommit: https://github.com/o/r/commit/abc1234\n---\n# x\n');
    expect(lines('alpha', 'lists/accepted')).toEqual(['y']);
    expect(lines('alpha', 'lists/done')).toEqual(['x', 'w']);
  });

  it('accepted lists those to land', () => {
    expect(run('beta', 'accepted').stdout).toBe('x\ny\n');
    run('beta', 'landed', 'x', '--commit', 'abc1234');
    expect(run('alpha', 'accepted').stdout).toBe('y\n');
  });

  // Landed before review stayed on the branch: a landing commit, and no branch on origin.
  it('accepted moves one already on main to Done', () => {
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'tickets', 'x.md'), '---\ncommit: https://github.com/o/r/commit/abc1234\n---\n# x\n');
    git(a, 'add', '-A');
    git(a, 'commit', '-qm', 'x landed');
    git(a, 'push', '-q', 'origin', 'kanban');
    expect(run('beta', 'accepted').stdout).toBe('y\n');
    git(a, 'pull', '-q', '--rebase', 'origin', 'kanban');
    expect(lines('alpha', 'lists/accepted')).toEqual(['y']);
    expect(lines('alpha', 'lists/done')).toEqual(['x']);
  });

  // A branch's link is not a landing.
  it('accepted lists one linking its branch', () => {
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'tickets', 'x.md'), '---\ncommit: https://github.com/o/r/compare/main...t/x\n---\n# x\n');
    git(a, 'add', '-A');
    git(a, 'commit', '-qm', 'x in review');
    git(a, 'push', '-q', 'origin', 'kanban');
    expect(run('beta', 'accepted').stdout).toBe('x\ny\n');
  });

  // A rejected ticket reopened keeps its first landing commit, and its fix is on its branch.
  it('accepted lists one with a landing commit and its branch on origin', () => {
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'tickets', 'x.md'), '---\ncommit: https://github.com/o/r/commit/abc1234\n---\n# x\n');
    git(a, 'add', '-A');
    git(a, 'commit', '-qm', 'x landed');
    git(a, 'push', '-q', 'origin', 'kanban');
    git(a, 'push', '-q', 'origin', 'kanban:refs/heads/t/x');
    expect(run('beta', 'accepted').stdout).toBe('x\ny\n');
    expect(lines('alpha', 'lists/accepted')).toEqual(['x', 'y']);
  });
});

describe('a parent follows its children', () => {
  // Tickets written and pushed from alpha: p's steps are x and y, g's are p and z, and w comes
  // after p. `lists` as a board's move would leave them.
  const seed = (lists, fronts = {}) => {
    const a = station('alpha');
    git(a, 'pull', '-q', '--rebase', 'origin', 'kanban');
    const tickets = { p: 'children: x, y', g: 'children: p, z', w: 'after: p', ...fronts };
    for (const [s, front] of Object.entries(tickets)) fs.writeFileSync(path.join(a, 'tickets', `${s}.md`), `---\n${front}\n---\n# ${s}\n`);
    for (const [status, slugs] of Object.entries(lists)) fs.writeFileSync(path.join(a, 'lists', status), slugs.map(s => `${s}\n`).join(''));
    git(a, 'add', '-A');
    git(a, 'commit', '-qm', 'seed');
    git(a, 'push', '-q', 'origin', 'kanban');
  };
  const pulled = (name, file) => {
    git(station(name), 'pull', '-q', '--rebase', 'origin', 'kanban');
    return lines(name, file);
  };

  it('children adds to the field, each once', () => {
    seed({ queued: ['p', 'x', 'y', 'z'] }, { p: 'created: 2026-12-01' });
    expect(run('alpha', 'children', 'p', 'x', 'y').status).toBe(0);
    expect(run('alpha', 'children', 'p', 'y', 'z').status).toBe(0);
    expect(pulled('beta', 'tickets/p.md')).toEqual(['---', 'created: 2026-12-01', 'children: x, y, z', '---', '# p']);
    expect(run('alpha', 'children', 'p', 'p').stderr).toBe("kanban: p can't be its own child\n");
  });

  it('a parent isn\'t claimed: claim refuses it, next and work pass it by', () => {
    seed({ queued: ['g', 'p', 'x', 'y', 'z'] });
    const r = run('alpha', 'claim', 'p');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('kanban: p has children (x, y): its work is theirs\n');
    expect(run('beta', 'work').stdout).toBe('queued x\n');
    expect(run('beta', 'next').stdout).toBe('x\n');
  });

  it('a child claimed brings its parent, and the parent\'s, to the bottom of WIP, unclaimed; one there keeps its place', () => {
    seed({ queued: ['p', 'x', 'y', 'z'], active: [], done: ['g'] });
    expect(run('alpha', 'claim', 'x').status).toBe(0);
    expect(pulled('beta', 'lists/active')).toEqual(['x', 'p', 'g']);
    expect(lines('beta', 'lists/queued')).toEqual(['y', 'z']);
    expect(lines('beta', 'lists/done')).toEqual([]);
    expect(claimer('beta', 'p')).toBe(null);
    expect(claimer('beta', 'g')).toBe(null);
    // Its child set aside, the parent stays.
    expect(run('alpha', 'block', 'x').status).toBe(0);
    expect(pulled('beta', 'lists/active')).toEqual(['p', 'g']);
    expect(run('beta', 'claim', 'y').status).toBe(0);
    expect(pulled('alpha', 'lists/active')).toEqual(['p', 'g', 'y']);
  });

  it('the last child landed moves its parent to Done, done as a landing is, and the parent\'s too', () => {
    seed({ queued: ['w'], active: ['p', 'g'], accepted: ['x'], done: ['y', 'z'] }, { p: 'children: x, y\nblocked: paused\nassigned: beta' });
    run('alpha', 'land', 'x');
    expect(run('alpha', 'landed', 'x', '--commit', 'abc1234').status).toBe(0);
    expect(pulled('beta', 'lists/done')).toEqual(['g', 'p', 'x', 'y', 'z']);
    expect(lines('beta', 'lists/active')).toEqual([]);
    expect(lines('beta', 'tickets/p.md')).toEqual(['---', 'children: x, y', '---', '# p']);
    expect(lines('beta', 'tickets/w.md')).toEqual(['# w']);
  });

  it('a child in Won\'t Do is out of its parent\'s children; the rest all in Done, the parent goes there; a parent in Won\'t Do stays', () => {
    seed({ queued: ['p', 'y', 'z'], done: ['x'] });
    const a = station('alpha');
    fs.writeFileSync(path.join(a, 'lists', 'queued'), 'p\nz\n');
    fs.writeFileSync(path.join(a, 'lists', 'nope'), 'y\ng\n');
    git(a, 'add', '-A');
    git(a, 'commit', '-qm', 'order');
    git(a, 'push', '-q', 'origin', 'kanban');
    // The next command that writes a list settles it.
    expect(run('alpha', 'claim', 'z').status).toBe(0);
    expect(pulled('beta', 'tickets/p.md')).toEqual(['---', 'children: x', '---', '# p']);
    expect(lines('beta', 'lists/done')).toEqual(['p', 'x']);
    // A parent in Won't Do stays there, its child in WIP.
    expect(lines('beta', 'lists/active')).toEqual(['z']);
    expect(lines('beta', 'lists/nope')).toEqual(['y', 'g']);
  });

  it('its last child in Won\'t Do, a parent stays where it is, its field empty; a child added to it follows as any', () => {
    seed({ queued: ['p', 'z'], nope: ['x', 'y', 'g'] });
    expect(run('alpha', 'claim', 'z').status).toBe(0);
    expect(pulled('beta', 'tickets/p.md')).toEqual(['---', 'children:', '---', '# p']);
    expect(lines('beta', 'lists/queued')).toEqual(['p']);
    expect(run('alpha', 'children', 'p', 'z').status).toBe(0);
    expect(pulled('beta', 'tickets/p.md')).toEqual(['---', 'children: z', '---', '# p']);
    expect(lines('beta', 'lists/active')).toEqual(['z', 'p']);
  });
});
