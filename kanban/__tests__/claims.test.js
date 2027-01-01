import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { stationName, baseHandle, handles, colourOf, parseClaim, formatClaim } from '../station.mjs';

// Who works which ticket: a claim is .kanban/claims/<slug> (kanban/station.mjs). The board
// shows it on the card: its claimant's handle after the title, in the station's colour, this
// station's claims bold and a stale one dim with its age. `u` releases one after a y/n confirm.
// Moving a card into Active claims it for this station; moving it out drops its claim.
// A terminal colour or style code, stripped to read a rendered line as text.
const SGR = new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, 'g');
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
const HOUR = 3600 * 1000;

// A station's name stays the same across networks: on macOS its LocalHostName, not the hostname
// a network hands it. A name configured comes first.
describe('a station\'s name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'station-'));
  const env = {};
  // No repository, and no global or system config: no \`kanban.station\` configured.
  const saved = { global: process.env.GIT_CONFIG_GLOBAL, nosystem: process.env.GIT_CONFIG_NOSYSTEM };
  beforeAll(() => { process.env.GIT_CONFIG_GLOBAL = '/dev/null'; process.env.GIT_CONFIG_NOSYSTEM = '1'; });
  afterAll(() => {
    for (const [k, v] of [['GIT_CONFIG_GLOBAL', saved.global], ['GIT_CONFIG_NOSYSTEM', saved.nosystem]]) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });
  it('on macOS is its LocalHostName, whatever network names it', () => {
    const local = () => 'Christophers-MacBook-Pro-3';
    expect(stationName({ cwd: dir, env, host: 'christohersmbp3.lan', platform: 'darwin', localHostName: local })).toBe('Christophers-MacBook-Pro-3');
    expect(stationName({ cwd: dir, env, host: 'Christophers-MacBook-Pro-3.local', platform: 'darwin', localHostName: local })).toBe('Christophers-MacBook-Pro-3');
  });

  it('on macOS with no LocalHostName, and elsewhere, is the hostname without its domain', () => {
    expect(stationName({ cwd: dir, env, host: 'box.lan', platform: 'darwin', localHostName: () => '' })).toBe('box');
    expect(stationName({ cwd: dir, env, host: 'box.lan', platform: 'linux', localHostName: () => 'never' })).toBe('box');
  });

  it('BREVITY_STATION comes before the machine\'s name', () => {
    expect(stationName({ cwd: dir, env: { BREVITY_STATION: 'st' }, host: 'box.lan', platform: 'darwin', localHostName: () => 'Mac' })).toBe('st');
  });
});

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
    expect(handles(['studio', 'Christophers-MacBook-Pro-3'])).toEqual(new Map([['Christophers-MacBook-Pro-3', 'pro3'], ['studio', 'stud']]));
    expect(handles(['studio-left', 'studio-right'])).toEqual(new Map([['studio-left', 'studiol'], ['studio-right', 'studior']]));
    expect(handles(['Bobs-MacBook-Air', 'Annes-MacBook-Air'])).toEqual(new Map([['Annes-MacBook-Air', 'air'], ['Bobs-MacBook-Air', 'air(1)']]));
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
  fs.copyFileSync(path.join(path.dirname(BOARD), 'rejections.mjs'), path.join(kanban, 'rejections.mjs'));
  write(path.join(root, '.kanban', 'columns'), 'active Active\nqueued Queued\n');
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
  it('names its claimant by handle; one station, from its board or an agent there, reads as one', () => {
    expect(board.claimTag('a')).toMatchObject({ handle: 'stud', own: true, stale: false, text: ' [stud]' });
    expect(board.claimTag('b')).toMatchObject({ handle: 'pro3', own: false, stale: false, text: ' [pro3]' });
  });

  it('shows a stale claim\'s age', () => {
    expect(board.claimTag('c')).toMatchObject({ handle: 'pro3', stale: true, text: ' [pro3] 5h' });
  });

  it('is printed with its handle', () => {
    const out = execFileSync('node', [path.join(kanban, 'board.mjs'), '--print'], { cwd: root, env: { ...process.env } }).toString();
    expect(out).toBe('## Active (active, 3)\n* A  [a] [stud]\n- B  [b] [pro3]\n- C  [c] [pro3]\n\n## Queued (queued, 0)\n\n');
  });

  // A long title is cut to make room: the handle always ends the card, in its colour.
  it('keeps its handle whole however long its title', () => {
    ticket('d', 'A title long enough to wrap past the two lines a card shows at this width, and on');
    write(path.join(lists, 'active'), 'a\nb\nc\nd\n');
    claim('d', 'Annes-MacBook-Air');
    board.reload();
    const [first, last] = board.cardsOf('active', 30)[3];
    expect(first).toBe('- A title long enough to wrap ');
    expect(last).toBe('  past the two lines a… [air] ');
    const written = [];
    const write0 = process.stdout.write;
    process.stdout.write = (s) => { written.push(String(s)); return true; };
    try { board.render(); } finally { process.stdout.write = write0; }
    expect(written.join('')).toContain(`38;5;${colourOf('Annes-MacBook-Air')}mair`);
  });

  it('with a short title, has its handle after it', () => {
    expect(board.cardsOf('active', 30)[0]).toEqual(['* A [stud]                    ']);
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

describe('moving a card', () => {
  const RIGHT = String.fromCharCode(27) + '[C';

  it('into Active claims it for this station', async () => {
    ticket('q', 'Q');
    write(path.join(lists, 'queued'), 'q\n');
    board.reload();
    keys(RIGHT, 'm', 'a', ' ');
    await settled();
    expect(fs.readFileSync(path.join(claims, 'q'), 'utf8')).toMatch(/^station: Kates-Mac-Studio\nsince: /);
    expect(git('status', '--short')).toBe('');
  });

  it('out of Active drops its claim, whoever holds it', async () => {
    keys('\x1b[B', 'm', 'q', ' ');
    await settled();
    expect(fs.readdirSync(claims).sort()).toEqual(['a', 'c']);
    expect(git('status', '--short')).toBe('');
  });

  it('within Active keeps it', async () => {
    keys(' ', '\x1b[B', ' ');
    await settled();
    expect(fs.readdirSync(claims).sort()).toEqual(['a', 'b', 'c']);
  });
});

