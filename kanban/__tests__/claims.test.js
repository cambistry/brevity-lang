import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { baseHandle, handles, colourOf, parseClaim, formatClaim } from '../station.mjs';

// Who works which ticket: a claim is .kanban/claims/<slug> (kanban/station.mjs). The board
// shows it on the card: a bar in the station's colour and its handle after the title, this
// station's claims bold and a stale one dim with its age. `u` releases one after a y/n confirm.
// A terminal colour or style code, stripped to read a rendered line as text.
const SGR = new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, 'g');
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
const HOUR = 3600 * 1000;

describe('a station\'s handle', () => {
  it('is its hostname without the domain, an owner\'s possessive or the product line', () => {
    expect(baseHandle('Christophers-MacBook-Pro-3.local')).toBe('pro3');
    expect(baseHandle('chris-mini.lan')).toBe('mini');
    expect(baseHandle('studio')).toBe('studio');
  });

  it('is its initials when nothing else is left', () => {
    expect(baseHandle('Kates-iMac')).toBe('ki');
  });

  it('is four characters, longer only to tell two stations apart, and numbered when two read alike', () => {
    expect([...handles(['studio', 'Christophers-MacBook-Pro-3'])]).toEqual([['studio', 'stud'], ['Christophers-MacBook-Pro-3', 'pro3']]);
    expect([...handles(['studio-left', 'studio-right'])]).toEqual([['studio-left', 'studiol'], ['studio-right', 'studior']]);
    expect([...handles(['Annes-MacBook-Air', 'Bobs-MacBook-Air'])]).toEqual([['Annes-MacBook-Air', 'air'], ['Bobs-MacBook-Air', 'air2']]);
  });

  it('has a colour of its full name, the same each time', () => {
    expect(colourOf('Christophers-MacBook-Pro-3')).toBe(colourOf('Christophers-MacBook-Pro-3'));
  });
});

describe('a claim file', () => {
  it('reads back what it says', () => {
    const c = { station: 'x', agent: true, since: '2026-12-01T10:00:00.000Z', last: '2026-12-01T11:00:00.000Z' };
    expect(parseClaim(formatClaim(c))).toEqual(c);
  });
});

let root, tickets, lists, claims, kanban, board, stop;
const write = (file, text) => fs.writeFileSync(file, text);
const ticket = (slug, title) => write(path.join(tickets, `${slug}.md`), `---\ncreated: 2026-11-30\n---\n# ${title}\n`);
const claim = (slug, station, { agent = false, quiet = 0 } = {}) => {
  const at = new Date(Date.now() - quiet).toISOString();
  write(path.join(claims, slug), formatClaim({ station, agent, since: at, last: at }));
};
const keys = (...ks) => ks.forEach(k => board.onKey(k));
const settled = () => board.enqueue(() => {});
const git = (...args) => execFileSync('git', args, { cwd: path.join(root, '.kanban') }).toString().trim();

beforeEach(async () => {
  process.env.BREVITY_STATION = 'Kates-Mac-Studio';
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-claims-')));
  kanban = path.join(root, 'kanban');
  tickets = path.join(root, '.kanban', 'tickets');
  lists = path.join(root, '.kanban', 'lists');
  claims = path.join(root, '.kanban', 'claims');
  for (const dir of [kanban, tickets, lists, claims]) fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(BOARD, path.join(kanban, 'board.mjs'));
  fs.copyFileSync(path.join(path.dirname(BOARD), 'station.mjs'), path.join(kanban, 'station.mjs'));
  write(path.join(kanban, 'columns'), 'active Active\n');
  ticket('a', 'A');
  ticket('b', 'B');
  ticket('c', 'C');
  write(path.join(lists, 'active'), 'a\nb\nc\n');
  claim('a', 'Kates-Mac-Studio');
  claim('b', 'Christophers-MacBook-Pro-3', { agent: true });
  claim('c', 'Christophers-MacBook-Pro-3', { quiet: 5 * HOUR });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'lists');
  board = await import(pathToFileURL(path.join(kanban, 'board.mjs')).href);
  board.reload();
  stop = board.onDiskChange(board.refreshBoard);
});

afterEach(async () => {
  stop();
  await settled();
  fs.rmSync(root, { recursive: true, force: true });
  delete process.env.BREVITY_STATION;
});

describe('a claimed card', () => {
  it('names its station by handle, an agent\'s with ·a', () => {
    expect(board.claimTag('a')).toMatchObject({ handle: 'stud', own: true, stale: false, text: ' ·stud' });
    expect(board.claimTag('b')).toMatchObject({ handle: 'pro3·a', own: false, stale: false, text: ' ·pro3·a' });
  });

  it('shows a stale claim\'s age', () => {
    expect(board.claimTag('c')).toMatchObject({ handle: 'pro3', stale: true, text: ' ·pro3 5h' });
  });

  it('is printed with its handle', () => {
    const out = execFileSync('node', [path.join(kanban, 'board.mjs'), '--print'], { cwd: root, env: { ...process.env } }).toString();
    expect(out).toBe('## Active (active, 3)\n- A  [a] ·stud\n- B  [b] ·pro3·a\n- C  [c] ·pro3\n\n');
  });

  it('is said in full in the split pane', () => {
    keys('\x1b[B');
    const plain = board.splitPane(80, 10).map(l => l.replace(SGR, '').trimEnd());
    expect(plain[2]).toBe(' claimed by Christophers-MacBook-Pro-3 (agent), 0m ago');
  });
});

describe('u on a claimed card', () => {
  it('releases the claim on y', async () => {
    keys('u');
    expect(board.S.confirm).toEqual({ slug: 'a', action: 'release' });
    keys('y');
    await settled();
    expect(fs.readdirSync(claims).sort()).toEqual(['b', 'c']);
    expect(git('status', '--short')).toBe('');
  });

  it('keeps it on anything else', () => {
    keys('u', 'n');
    expect(fs.readdirSync(claims).sort()).toEqual(['a', 'b', 'c']);
  });

  it('deleting a ticket removes its claim', async () => {
    keys('d', 'y');
    await settled();
    expect(fs.readdirSync(claims).sort()).toEqual(['b', 'c']);
  });
});
