import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

// A ticket rejected from Review says why (notes/rejection-comments-2026-12-02.md): moving a card
// from Review to reJected asks for the reason, appended to the ticket as a dated `## Rejected`
// section. kanban/board.mjs imported from a copy in a scratch tree, driven by its own key handler.
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
const RIGHT = '\x1b[C';
const ENTER = '\r';
const ESCAPE = '\x1b';

let root, lists, tickets, board;

const write = (file, text) => fs.writeFileSync(file, text);
const ticket = (slug, title) => write(path.join(tickets, `${slug}.md`), `---\ncreated: 2026-11-29\n---\n# ${title}\n`);
const list = (status, ...slugs) => write(path.join(lists, status), slugs.map(s => `${s}\n`).join(''));
const onDisk = (status) => fs.readFileSync(path.join(lists, status), 'utf8').trim().split('\n').filter(Boolean);
const text = (slug) => fs.readFileSync(path.join(tickets, `${slug}.md`), 'utf8');
const keys = (...ks) => ks.forEach(k => board.onKey(k));
const settled = () => board.enqueue(() => {});
// The local date, as the board writes it (board.mjs's today), not UTC's.
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

beforeEach(async () => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-reject-')));
  const kanban = path.join(root, 'kanban');
  lists = path.join(root, '.kanban', 'lists');
  tickets = path.join(root, '.kanban', 'tickets');
  fs.mkdirSync(tickets, { recursive: true });
  fs.mkdirSync(lists, { recursive: true });
  fs.mkdirSync(kanban, { recursive: true });
  for (const f of ['board.mjs', 'station.mjs', 'rejections.mjs']) fs.copyFileSync(path.join(path.dirname(BOARD), f), path.join(kanban, f));
  write(path.join(root, '.kanban', 'columns'), 'inbox Inbox\nreview Review\nrejected reJected\nblocked Blocked\n');
  ticket('a', 'A');
  ticket('b', 'B');
  list('inbox', 'b');
  list('review', 'a');
  list('rejected');
  list('blocked');
  const git = (...args) => execFileSync('git', args, { cwd: path.join(root, '.kanban') });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'lists');
  board = await import(pathToFileURL(path.join(kanban, 'board.mjs')).href);
  board.reload();
});

afterEach(async () => {
  await settled();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('a card moved from Review to reJected asks why', () => {
  it('enter appends the reason to the ticket, and the move stands', async () => {
    keys(RIGHT, ' ', RIGHT, ' ');
    expect(board.S.rejecting).toEqual({ slug: 'a', text: '' });
    keys(...'skips the unfiled column', ENTER);
    expect(board.S.rejecting).toBe(null);
    await settled();
    expect(onDisk('rejected')).toEqual(['a']);
    expect(text('a')).toBe(`---\ncreated: 2026-11-29\n---\n# A\n\n## Rejected ${today()}\n\nskips the unfiled column\n`);
  });

  it('esc skips it, and the move stands', async () => {
    keys(RIGHT, 'm', 'j', ' ', ESCAPE);
    await settled();
    expect(onDisk('rejected')).toEqual(['a']);
    expect(text('a')).toBe('---\ncreated: 2026-11-29\n---\n# A\n');
  });

  it('enter with nothing typed adds nothing', async () => {
    keys(RIGHT, 'm', 'j', ENTER, ENTER);
    await settled();
    expect(text('a')).toBe('---\ncreated: 2026-11-29\n---\n# A\n');
  });

  it('a move to reJected from anywhere else asks nothing', () => {
    keys(' ', RIGHT, RIGHT, ' ');
    expect(board.S.rejecting).toBe(null);
  });
});

describe('--print marks a ticket with an open rejection', () => {
  it('until a line `Answered by` closes it', () => {
    write(path.join(tickets, 'a.md'), '---\ncreated: 2026-11-29\n---\n# A\n\n## Rejected 2026-12-02\n\nwhy\n');
    board.reload();
    expect(board.boardText([])).toContain('- A  [a] !rejected\n');
    write(path.join(tickets, 'a.md'), '---\ncreated: 2026-11-29\n---\n# A\n\n## Rejected 2026-12-02\n\nwhy\n\nAnswered by abc123 (a).\n');
    board.reload();
    expect(board.boardText([])).toContain('- A  [a]\n');
  });
});
