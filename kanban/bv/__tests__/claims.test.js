import { EventEmitter } from 'events';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// The board's claims (kanban/bv/model/claims.bv, kanban/bv/system/station.mjs), as its view shows them, run by
// plover over a .kanban of its own on a stand-in terminal, this station named by BREVITY_STATION and
// the time fixed. A reversed run (the cursor) shows as «…», a carried card as […]; the rest of the
// styling is dropped.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-claims-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
const tickets = join(root, '.kanban', 'tickets');
const claims = join(root, '.kanban', 'claims');
for (const d of [app, lists, tickets, claims]) mkdirSync(d, { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.plover-build|\.scratch/.test(src) });
writeFileSync(join(root, '.kanban', 'columns'), 'inbox   Inbox\nactive  Active\ndone    Done\n');
// .kanban as a worktree has it: the board starts only over one.
writeFileSync(join(root, '.kanban', '.git'), 'gitdir: none\n');
writeFileSync(join(lists, 'inbox'), 'alpha\nbeta\n');
writeFileSync(join(tickets, 'alpha.md'), '# Alpha\n');
writeFileSync(join(tickets, 'beta.md'), '# Beta\n');
// Another station's claim, quiet 36 hours: stale.
writeFileSync(join(claims, 'beta'), 'station: Chriss-Mac-mini\nsince: 2026-12-01T00:00:00.000Z\nlast: 2026-12-01T00:00:00.000Z\n');

const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
const timers = { setInterval, clearInterval, setTimeout, clearTimeout, now: () => NOW };
const written = [];
const stdin = Object.assign(new EventEmitter(), { isTTY: true, setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 90, rows: 12, write: (s) => { written.push(s); return true; } });
const proc = { env: { BREVITY_STATION: 'Christophers-MacBook-Pro-3', KANBAN_STALE_HOURS: '1.5' }, stdin, stdout, on() {}, exit() {} };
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

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the board\'s claims', () => {
  it('a claimed card shows its claimant\'s handle, and its age once stale; the split pane says the claim in full', async () => {
    expect((await screen()).slice(2, 4)).toEqual(['«- Alpha                                    »', '- Beta [mini] 36h']);
    expect((await key('\x1b[B')).slice(9)).toEqual([
      '──────────────────────────────────────────────────────────────────────────────────────────',
      ' Beta · beta.md',
      ' claimed by Chriss-Mac-mini, 36h ago, stale',
    ]);
  });

  it('the peek says it too', async () => {
    expect((await key('\r'))[1]).toBe(' Inbox  ·  beta.md  ·  claimed by Chriss-Mac-mini, 36h ago, stale');
    await key('\x1b');
  });

  it('moving a card into Active claims it for this station: its bullet *, its handle', async () => {
    await key('f');
    await key('\x1b[A');
    await key(' ');
    await key('\x1b[C');
    expect((await key('\r')).slice(0, 3)).toEqual([
      ' Inbox 1                                      « Active 1 / 1                             ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Beta [mini] 36h                             «* Alpha [pro3]                             »',
    ]);
    await new Promise((r) => setTimeout(r, 100));
    expect(readFileSync(join(claims, 'alpha'), 'utf8')).toBe('station: Christophers-MacBook-Pro-3\nsince: 2026-12-02T12:00:00.000Z\nlast: 2026-12-02T12:00:00.000Z\n');
  });

  it('moving it out of Active releases its claim', async () => {
    await key(' ');
    await key('\x1b[D');
    expect((await key('\r')).slice(2, 4)).toEqual(['«- Alpha                                    »', '- Beta [mini] 36h']);
    await new Promise((r) => setTimeout(r, 100));
    expect(existsSync(join(claims, 'alpha'))).toBe(false);
  });

  it('u releases the claim under the cursor after a y, whoever holds it; anything else keeps it', async () => {
    await key('\x1b[B');
    expect((await key('u'))[11]).toBe('Release the claim on beta? (y/n)');
    expect((await key('x'))[3]).toBe('«- Beta [mini] 36h                          »');
    await key('u');
    expect((await key('y')).slice(3)).toEqual(['«- Beta                                     »', '', '', '', '', '', '', 'Beta  (beta)', 'released beta']);
    await new Promise((r) => setTimeout(r, 100));
    expect(existsSync(join(claims, 'beta'))).toBe(false);
  });

  it('says a claim\'s times only where they read as times; quiet 75 minutes is not stale after 1.5 hours', async () => {
    const last = new Date(NOW - 75 * 60 * 1000).toISOString();
    writeFileSync(join(claims, 'alpha'), `station: Chriss-Mac-mini\nsince: soon\nlast: ${last}\n`);
    let lines = await screen();
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('Alpha [mini]')); i++) lines = await screen();
    expect(lines[2]).toBe('- Alpha [mini]');
    await key('\x1b[A');
    expect((await key('\r'))[1]).toBe(' Inbox  ·  alpha.md  ·  claimed by Chriss-Mac-mini (last activity 1h ago)');
    await key('\x1b');
  });

  it('a claim holds in WIP; a move anywhere else releases it, whoever holds it', async () => {
    await key(' ');
    await key('\x1b[C');
    await key('\r');
    await new Promise((r) => setTimeout(r, 100));
    expect(readFileSync(join(claims, 'alpha'), 'utf8')).toMatch(/^station: Chriss-Mac-mini\n/);
    await key(' ');
    await key('\x1b[C');
    await key('\r');
    await new Promise((r) => setTimeout(r, 100));
    expect(existsSync(join(claims, 'alpha'))).toBe(false);
  });

  it('b blocks the card in its front matter, then pauses it, then neither; one in WIP goes to the top of Queued, its claim released', async () => {
    await key(' ');
    await key('\x1b[D');
    let lines = await key('\r');
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('[pro3]')); i++) lines = await screen();
    lines = await key('b');
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('Alpha [design]')); i++) lines = await screen();
    expect(lines.some((l) => l.includes('Alpha [design]'))).toBe(true);
    expect(lines).toContain('blocked alpha');
    expect(readFileSync(join(tickets, 'alpha.md'), 'utf8')).toBe('---\nblocked: design\n---\n# Alpha\n');
    expect(readFileSync(join(lists, 'active'), 'utf8')).toBe('');
    expect(readFileSync(join(lists, 'queued'), 'utf8')).toBe('alpha\n');
    expect(existsSync(join(claims, 'alpha'))).toBe(false);
    // Carried back into WIP, it waits: not claimed.
    await key(' ');
    await key('\x1b[D');
    await key('\x1b[D');
    lines = await key('\r');
    expect(lines).toContain('alpha is blocked (design): not claimed');
    expect(existsSync(join(claims, 'alpha'))).toBe(false);
    // Paused there, it goes back.
    lines = await key('b');
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('Alpha [paused]')); i++) lines = await screen();
    expect(lines.some((l) => l.includes('Alpha [paused]'))).toBe(true);
    expect(lines).toContain('paused alpha');
    expect(readFileSync(join(tickets, 'alpha.md'), 'utf8')).toBe('---\nblocked: paused\n---\n# Alpha\n');
    expect(readFileSync(join(lists, 'queued'), 'utf8')).toBe('alpha\n');
    lines = await key('b');
    for (let i = 0; i < 20 && lines.some((l) => l.includes('paused]')); i++) lines = await screen();
    expect(lines).toContain('unblocked alpha');
    expect(readFileSync(join(tickets, 'alpha.md'), 'utf8')).toBe('# Alpha\n');
    // Waiting on nothing, carried into WIP, it's claimed again.
    await key(' ');
    await key('\x1b[D');
    await key('\x1b[D');
    lines = await key('\r');
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('Alpha [pro3]')); i++) lines = await screen();
    expect(lines.some((l) => l.includes('Alpha [pro3]'))).toBe(true);
    expect(readFileSync(join(lists, 'active'), 'utf8')).toBe('alpha\n');
  });

  it('a card depending on a ticket landing has ! for its bullet, claimed or not, its tag why it\'s blocked too, as written', async () => {
    const claim = readFileSync(join(claims, 'alpha'), 'utf8');
    writeFileSync(join(tickets, 'alpha.md'), '---\ndepends_on: beta\n---\n# Alpha\n');
    const until = async (want) => {
      let lines = await key('r');
      for (let i = 0; i < 10 && !lines.some((l) => l.includes(want)); i++) lines = await key('r');
      return lines;
    };
    let lines = await until('! Alpha [pro3]');
    expect(lines.some((l) => l.includes('! Alpha [pro3]'))).toBe(true);
    writeFileSync(join(tickets, 'alpha.md'), '---\ndepends_on: beta\nblocked: design\n---\n# Alpha\n');
    lines = await until('! Alpha [pro3: design]');
    expect(lines.some((l) => l.includes('! Alpha [pro3: design]'))).toBe(true);
    rmSync(join(claims, 'alpha'));
    lines = await until('! Alpha [design]');
    expect(lines.some((l) => l.includes('! Alpha [design]'))).toBe(true);
    writeFileSync(join(claims, 'alpha'), claim);
    writeFileSync(join(tickets, 'alpha.md'), '# Alpha\n');
    lines = await until('* Alpha [pro3]');
    expect(lines.some((l) => l.includes('* Alpha [pro3]'))).toBe(true);
  });

  it('a assigns the selected ticket to a station chosen, or not when escaped; again, it unassigns it once confirmed; not in WIP', async () => {
    // In WIP, its claim says who works it.
    expect(await key('a')).toContain('alpha is in WIP: its claim says who works it');
    expect(readFileSync(join(tickets, 'alpha.md'), 'utf8')).toBe('# Alpha\n');
    // The stations known: those that have claimed.
    writeFileSync(join(root, '.kanban', 'stations'), 'Christophers-MacBook-Pro-3\nChriss-Mac-mini\n');
    let lines = await key('r');
    lines = await key('\x1b[D');
    for (let i = 0; i < 5 && !lines.some((l) => /«- Beta\s*»/.test(l)); i++) lines = await key('\x1b[B');
    lines = await key('a');
    expect(lines.at(-1)).toMatch(/^Assign beta to: \[pro3\]  mini /);
    lines = await key('\x1b');
    expect(lines.at(-1)).not.toMatch(/^Assign/);
    expect(readFileSync(join(tickets, 'beta.md'), 'utf8')).toBe('# Beta\n');
    await key('a');
    lines = await key('\x1b[C');
    expect(lines.at(-1)).toMatch(/^Assign beta to:  pro3  \[mini\]/);
    lines = await key('\r');
    for (let i = 0; i < 10 && !lines.some((l) => l.includes('Beta [mini]')); i++) lines = await screen();
    expect(lines.some((l) => l.includes('Beta [mini]'))).toBe(true);
    expect(lines).toContain('assigned beta to mini');
    expect(readFileSync(join(tickets, 'beta.md'), 'utf8')).toBe('---\nassigned: Chriss-Mac-mini\n---\n# Beta\n');
    lines = await key('a');
    expect(lines.at(-1)).toBe('Unassign beta from mini? (y/n)');
    await key('n');
    expect(readFileSync(join(tickets, 'beta.md'), 'utf8')).toBe('---\nassigned: Chriss-Mac-mini\n---\n# Beta\n');
    await key('a');
    lines = await key('y');
    for (let i = 0; i < 10 && lines.some((l) => l.includes('Beta [mini]')); i++) lines = await screen();
    expect(lines).toContain('unassigned beta');
    expect(readFileSync(join(tickets, 'beta.md'), 'utf8')).toBe('# Beta\n');
    await key('\x1b[C');
  });

  it('a move into WIP doesn\'t claim a ticket assigned to another station', async () => {
    writeFileSync(join(tickets, 'beta.md'), '---\nassigned: Chriss-Mac-mini\n---\n# Beta\n');
    let lines = await key('r');
    lines = await key('\x1b[D');
    for (let i = 0; i < 5 && !lines.some((l) => /«- Beta/.test(l)); i++) lines = await key('\x1b[B');
    expect(lines.some((l) => /«- Beta \[mini\]/.test(l))).toBe(true);
    await key(' ');
    await key('\x1b[C');
    lines = await key('\r');
    expect(lines).toContain('beta is assigned to Chriss-Mac-mini');
    expect(existsSync(join(claims, 'beta'))).toBe(false);
    expect(readFileSync(join(lists, 'active'), 'utf8')).toContain('beta');
  });

  it('a move into Accepted clears a ticket\'s assignment', async () => {
    writeFileSync(join(root, '.kanban', 'columns'), 'inbox   Inbox\nactive  Active\naccepted  Accepted\ndone    Done\n');
    let lines = await key('r');
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('Accepted')); i++) lines = await key('r');
    expect(lines.some((l) => /«- Beta \[mini\]/.test(l))).toBe(true);
    await key(' ');
    await key('\x1b[C');
    lines = await key('\r');
    for (let i = 0; i < 20 && lines.some((l) => l.includes('Beta [mini]')); i++) lines = await screen();
    expect(readFileSync(join(lists, 'accepted'), 'utf8')).toBe('beta\n');
    expect(readFileSync(join(tickets, 'beta.md'), 'utf8')).toBe('# Beta\n');
  });

  it('a card in Queued depending on one not in WIP, Review or Accepted nor above it has its ! red; a ! is bold', async () => {
    writeFileSync(join(root, '.kanban', 'columns'), 'inbox   Inbox\nactive  Active\nqueued  Queued\naccepted  Accepted\ndone    Done\n');
    // Gamma waits on delta, below it; delta on alpha, in WIP; epsilon on gamma, above it, and
    // on beta, in Accepted.
    writeFileSync(join(tickets, 'gamma.md'), '---\ndepends_on: delta\n---\n# Gamma\n');
    writeFileSync(join(tickets, 'delta.md'), '---\ndepends_on: alpha\n---\n# Delta\n');
    // Epsilon is blocked too: why, in its tag, in red.
    writeFileSync(join(tickets, 'epsilon.md'), '---\ndepends_on: gamma, beta\nblocked: design\n---\n# Epsilon\n');
    writeFileSync(join(lists, 'queued'), 'gamma\ndelta\nepsilon\n');
    const raw = async (want) => {
      let last = '';
      for (let i = 0; i < 20 && !want.test(last); i++) {
        written.length = 0;
        stdin.emit('data', 'r');
        await new Promise((r) => setTimeout(r, 100));
        last = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? last;
      }
      return last.split('\r\n');
    };
    await raw(/Queued/);
    await key('j');
    await key('q');
    let lines = await raw(/Epsilon/);
    const line = (title) => lines.find((l) => l.includes(title)) ?? '';
    expect(line('Gamma')).toMatch(/\x1b\[1m\x1b\[31m!\x1b\[39m(\x1b\[7m)?\x1b\[22m Gamma/);
    expect(line('Gamma')).not.toMatch(/Gamma.*\x1b\[31m/);
    expect(line('Delta')).toMatch(/\x1b\[1m!\x1b\[22m Delta/);
    expect(line('Epsilon')).toMatch(/Epsilon \x1b\[2m\[\x1b\[0m(\x1b\[7m)?\x1b\[31mdesign\x1b\[39m(\x1b\[7m)?\x1b\[2m\]/);
    expect(line('Epsilon')).toMatch(/\x1b\[1m!\x1b\[22m Epsilon/);
    // Delta above gamma: neither is red.
    writeFileSync(join(lists, 'queued'), 'delta\ngamma\nepsilon\n');
    lines = await raw(/Epsilon/);
    for (let i = 0; i < 20 && /\x1b\[31m/.test(line('Gamma')); i++) lines = await raw(/Epsilon/);
    expect(line('Gamma')).not.toMatch(/\x1b\[31m/);
    // Delta, on top, carried into WIP: it depends on alpha, so isn't claimed.
    await key('[');
    await key(' ');
    await key('\x1b[D');
    const shown = await key('\r');
    expect(shown).toContain('delta depends on alpha: not claimed');
    expect(existsSync(join(claims, 'delta'))).toBe(false);
  });

  it('w highlights the selected ticket\'s dependencies on screen, across columns, until the next key, which does nothing else', async () => {
    // Gamma, in Queued, depends on delta, now in WIP beside it.
    await key('j');
    await key('q');
    await key('[');
    const paint = async (k) => {
      written.length = 0;
      stdin.emit('data', k);
      let last = '';
      for (let i = 0; i < 50 && !last; i++) {
        await new Promise((r) => setTimeout(r, 20));
        last = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? '';
      }
      return last.split('\r\n');
    };
    let lines = await paint('w');
    expect(lines.find((l) => l.includes('Delta'))).toMatch(/\x1b\[30;46m[^\n]*Delta/);
    expect(lines.find((l) => l.includes('Epsilon'))).not.toMatch(/\x1b\[30;46m/);
    expect(lines.at(-1)).toMatch(/gamma's dependencies on screen, in cyan: any key ends/);
    // b ends it, blocking nothing.
    lines = await paint('b');
    expect(lines.find((l) => l.includes('Delta'))).not.toMatch(/\x1b\[30;46m/);
    expect(readFileSync(join(tickets, 'gamma.md'), 'utf8')).toBe('---\ndepends_on: delta\n---\n# Gamma\n');
    // A mouse wheel ends it too.
    lines = await paint('w');
    expect(lines.find((l) => l.includes('Delta'))).toMatch(/\x1b\[30;46m/);
    lines = await paint('\x1b[<65;60;8M');
    expect(lines.find((l) => l.includes('Delta'))).not.toMatch(/\x1b\[30;46m/);
    // A ticket that depends on none says so.
    await key('\x1b[D');
    await key('\x1b[B');
    expect(await key('w')).toContain('alpha depends on nothing');
  });
});
