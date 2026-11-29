import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// kanban/board.mjs --watch, run on a copy of the board in a scratch tree, so each
// change below is a real change on disk. The board finds its tickets, lists and
// columns beside its own file, so the copy needs no configuration.
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
// "Real time": well under the old 15 s poll, with room for a loaded machine (a full test run
// spawns many processes beside this one).
const PROMPT_MS = 5000;

let root, kanban, lists, board, prints, waiting;

const ticket = (dir, slug, title) =>
  fs.writeFileSync(path.join(kanban, dir, `${slug}.md`), `---\ncreated: 2026-11-29\n---\n# ${title}\n`);
const list = (status, ...slugs) =>
  fs.writeFileSync(path.join(lists, status), slugs.map(s => `kanban/tickets/${s}.md\n`).join(''));

// Resolves with the first print equal to `expected`, failing after PROMPT_MS.
function shows(expected) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting = null;
      reject(new Error(`not shown within ${PROMPT_MS} ms:\n${expected}\nlast print:\n${prints.at(-1)}`));
    }, PROMPT_MS);
    waiting = (p) => {
      if (p !== expected) return;
      clearTimeout(timer);
      waiting = null;
      resolve();
    };
    prints.forEach(p => waiting && waiting(p));
    prints = [];
  });
}

beforeEach(async () => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-watch-')));
  kanban = path.join(root, 'kanban');
  lists = path.join(root, '.kanban', 'lists');
  for (const dir of ['tickets', 'finished']) fs.mkdirSync(path.join(kanban, dir), { recursive: true });
  fs.mkdirSync(lists, { recursive: true });
  fs.copyFileSync(BOARD, path.join(kanban, 'board.mjs'));
  fs.writeFileSync(path.join(kanban, 'columns'), 'inbox Inbox\ntodo To Do\n');
  ticket('tickets', 'a', 'A');
  ticket('tickets', 'b', 'B');
  list('inbox', 'a');
  list('todo', 'b');

  prints = [];
  waiting = null;
  board = spawn(process.execPath, [path.join(kanban, 'board.mjs'), '--watch'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let buffered = '';
  board.stdout.setEncoding('utf8');
  board.stdout.on('data', (chunk) => {
    buffered += chunk;
    let end;
    while ((end = buffered.indexOf('\n.\n')) >= 0) {
      const p = buffered.slice(0, end + 1);
      buffered = buffered.slice(end + 3);
      if (waiting) waiting(p); else prints.push(p);
    }
  });
  await shows('## Inbox (inbox, 1)\n- A  [a]\n\n## To Do (todo, 1)\n- B  [b]\n\n');
});

afterEach(() => {
  board.kill();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('the board shows changes on disk as they happen', () => {
  it('a ticket moved from one list to another', async () => {
    list('inbox');
    list('todo', 'a', 'b');
    await shows('## Inbox (inbox, 0)\n\n## To Do (todo, 2)\n- A  [a]\n- B  [b]\n\n');
  });

  it('a list replaced whole, as an editor or a rebase writes it', async () => {
    const tmp = path.join(root, '.kanban', 'todo.tmp');
    fs.writeFileSync(tmp, 'kanban/tickets/b.md\nkanban/tickets/a.md\n');
    fs.renameSync(tmp, path.join(lists, 'todo'));
    list('inbox');
    await shows('## Inbox (inbox, 0)\n\n## To Do (todo, 2)\n- B  [b]\n- A  [a]\n\n');
  });

  it('a new ticket file, in no list, at the top of Inbox', async () => {
    ticket('tickets', 'c', 'C');
    await shows('## Inbox (inbox, 2)\n- C  [c]\n- A  [a]\n\n## To Do (todo, 1)\n- B  [b]\n\n');
  });

  it('a ticket retitled', async () => {
    ticket('tickets', 'a', 'A, retitled');
    await shows('## Inbox (inbox, 1)\n- A, retitled  [a]\n\n## To Do (todo, 1)\n- B  [b]\n\n');
  });

  it('a column added to the columns file', async () => {
    fs.writeFileSync(path.join(kanban, 'columns'), 'inbox Inbox\ntodo To Do\nqueued Queued\n');
    await shows('## Inbox (inbox, 1)\n- A  [a]\n\n## To Do (todo, 1)\n- B  [b]\n\n## Queued (queued, 0)\n\n');
  });

  it('a tree it cannot read, said, and then the tree once it can', async () => {
    ticket('finished', 'a', 'A');
    await shows('board: not reloaded: a.md is in both tickets/ and finished/\n');
    fs.rmSync(path.join(kanban, 'finished', 'a.md'));
    await shows('## Inbox (inbox, 1)\n- A  [a]\n\n## To Do (todo, 1)\n- B  [b]\n\n');
  });
});
