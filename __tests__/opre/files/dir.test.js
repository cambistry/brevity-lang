import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, unlinkSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { join } from 'path';
import { createFiles } from '../../../opre/file.mjs';
import { createDirs } from '../../../opre/dir.mjs';

// opre's own `Dir` (opre/dir.mjs), beside its `File`, spoken to by its messages: what an
// actor sends it and what it sends back (notes/dir-names-entries-and-path-2026-12-01.md).
// The app is a fresh folder; `main` is the file that sends.
const root = mkdtempSync(join(tmpdir(), 'opre-dir-'));
const main = join(root, 'main.bv');
const tickets = join(root, 'tickets');
const version = (text) => createHash('sha256').update(text).digest('hex');

// Every message either service sends, by the id it answers.
const sent = [];
const post = (msg) => sent.push(msg);
const appRootOf = () => root;
const files = createFiles({ post, appRootOf });
const dirs = createDirs({ post, appRootOf, files });
const ask = async (to, msg) => {
  const [head, ...rest] = to;
  (head === 'File' ? files : dirs).receive({ from: 'c', ...msg }, main, rest);
  return sent.filter(m => m.id === msg.id).pop();
};
// A change reaches a watcher on the file system's time, not ours: wait for it to show.
const until = async (check) => {
  for (let i = 0; i < 100; i++) { if (check()) return; await new Promise((r) => setTimeout(r, 20)); }
};
const heard = (id) => sent.filter(m => m.id === id);

beforeAll(() => {
  mkdirSync(join(tickets, 'old'), { recursive: true });
  writeFileSync(join(tickets, 'b.md'), '# B\n');
  writeFileSync(join(tickets, 'a.md'), '# A\n');
  writeFileSync(join(tickets, 'notes.txt'), 'not a ticket');
  writeFileSync(join(tickets, 'old', 'c.md'), '# C\n');
});

afterAll(() => {
  files.close();
  dirs.close();
  rmSync(root, { recursive: true, force: true });
});

describe('opre Dir', () => {
  it('a glob gives its Dir and its base, the path from the app\'s root', async () => {
    expect(await ask(['Dir'], { id: '1', op: [['./tickets/*.md'], '$new'] }))
      .toEqual({ id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], to: 'c' });
    // The same glob from the root is the same Dir; another glob is another.
    expect(await ask(['Dir'], { id: '2', op: [['/tickets/*.md'], '$new'] }))
      .toEqual({ id: '2', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], to: 'c' });
    expect(await ask(['Dir'], { id: '3', op: [['./tickets/**/*.md'], '$new'] }))
      .toEqual({ id: '3', re: ['#<Dir:2>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], to: 'c' });
    expect(await ask(['Dir', '1'], { id: '4', op: 'path' })).toEqual({ id: '4', re: ['/tickets'], ty: ['Text'], to: 'c' });
  });

  it('a glob with no wildcard, or one that climbs after it, is no Dir', async () => {
    expect(await ask(['Dir'], { id: '1', op: [['./tickets/a.md'], '$new'] })).toEqual({ id: '1', ex: { $new: 'path' }, to: 'c' });
    expect(await ask(['Dir'], { id: '2', op: [['./*/../x'], '$new'] })).toEqual({ id: '2', ex: { $new: 'path' }, to: 'c' });
    expect(await ask(['Dir'], { id: '3', op: [['tickets/*'], '$new'] })).toEqual({ id: '3', ex: { $new: 'path' }, to: 'c' });
  });

  it('names are the files the glob matches, from its base, sorted', async () => {
    expect(await ask(['Dir', '1'], { id: '1', op: 'names' }))
      .toEqual({ id: '1', re: [['a.md', 'b.md']], ty: [[['Text'], { '%t': 'List' }]], to: 'c' });
    expect(await ask(['Dir', '2'], { id: '2', op: 'names' }))
      .toEqual({ id: '2', re: [['a.md', 'b.md', 'old/c.md']], ty: [[['Text'], { '%t': 'List' }]], to: 'c' });
  });

  it('an entry is the File of its path', async () => {
    expect(await ask(['Dir', '1', '[a.md]'], { id: '1', op: 'read' }))
      .toEqual({ id: '1', re: ['# A\n', version('# A\n')], ty: ['Text', 'Text'], to: 'c' });
    // The File named directly is the same representative.
    expect(await ask(['File'], { id: '2', op: [['./tickets/a.md'], '$new'] }))
      .toEqual({ id: '2', re: ['#<File:1>'], ty: ['File'], to: 'c' });
    expect(await ask(['Dir', '1', '[zz.md]'], { id: '3', op: 'read' }))
      .toEqual({ id: '3', re: [null, null], ty: ['null', 'null'], to: 'c' });
  });

  it('a key the glob can\'t match is no entry', async () => {
    expect(await ask(['Dir', '1', '[notes.txt]'], { id: '1', op: 'read' })).toEqual({ id: '1', ex: { read: 'key' }, to: 'c' });
    expect(await ask(['Dir', '1', '[old/c.md]'], { id: '2', op: 'read' })).toEqual({ id: '2', ex: { read: 'key' }, to: 'c' });
    expect(await ask(['Dir', '2', '[../x.md]'], { id: '3', op: 'read' })).toEqual({ id: '3', ex: { read: 'key' }, to: 'c' });
    expect(await ask(['Dir', '1', '[n.txt]'], { id: '4', op: [['x', {}], 'write!'] })).toEqual({ id: '4', ex: { 'write!': 'key' }, to: 'c' });
    expect(existsSync(join(tickets, 'n.txt'))).toBe(false);
  });

  it('writing an entry creates it, and the folders its key names', async () => {
    expect(await ask(['Dir', '2', '[new/deep/d.md]'], { id: '1', op: [['# D\n', { if: null }], 'write!'] }))
      .toEqual({ id: '1', re: ['ok'], ty: ['Text'], to: 'c' });
    expect(readFileSync(join(tickets, 'new', 'deep', 'd.md'), 'utf8')).toBe('# D\n');
    // Only if absent: it is there now.
    expect(await ask(['Dir', '2', '[new/deep/d.md]'], { id: '2', op: [['# E\n', { if: null }], 'write!'] }))
      .toEqual({ id: '2', re: ['conflict'], ty: ['Text'], to: 'c' });
    rmSync(join(tickets, 'new'), { recursive: true });
  });

  it('a watcher of names hears them now, and again on a create or delete', async () => {
    expect(await ask(['Dir', '1', 'names'], { id: 'n', op: '$sub' }))
      .toEqual({ id: 'n', re: [['a.md', 'b.md']], ty: [[['Text'], { '%t': 'List' }]], to: 'c' });
    writeFileSync(join(tickets, 'e.md'), '# E\n');
    await until(() => heard('n').length === 2);
    expect(heard('n')[1]).toEqual({ id: 'n', re: [['a.md', 'b.md', 'e.md']], ty: [[['Text'], { '%t': 'List' }]], to: 'c' });
    unlinkSync(join(tickets, 'e.md'));
    await until(() => heard('n').length === 3);
    expect(heard('n')[2]).toEqual({ id: 'n', re: [['a.md', 'b.md']], ty: [[['Text'], { '%t': 'List' }]], to: 'c' });
  });

  it('a watcher of the Dir hears each entry that changes, and null once it\'s deleted', async () => {
    expect(await ask(['Dir', '2'], { id: 'w', op: '$sub' })).toBeUndefined();
    expect(await ask(['Dir', '2', '[old/c.md]'], { id: 's', op: [['# C2\n'], '$set'] })).toBeUndefined();
    await until(() => heard('w').length === 1);
    expect(heard('w')[0]).toEqual({ id: 'w', re: ['old/c.md', '# C2\n'], ty: ['Text', 'Text'], to: 'c' });
    expect(await ask(['Dir', '2', '[old/c.md]'], { id: 'd', op: 'delete!' })).toEqual({ id: 'd', re: ['ok'], ty: ['Text'], to: 'c' });
    await until(() => heard('w').length === 2);
    expect(heard('w')[1]).toEqual({ id: 'w', re: ['old/c.md', null], ty: ['Text', 'null'], to: 'c' });
  });

  it('a change on disk reaches the Dir\'s watchers', async () => {
    expect(await ask(['Dir', '1'], { id: 'x', op: '$sub' })).toBeUndefined();
    writeFileSync(join(tickets, 'b.md'), '# B2\n');
    await until(() => heard('x').length === 1);
    expect(heard('x')[0]).toEqual({ id: 'x', re: ['b.md', '# B2\n'], ty: ['Text', 'Text'], to: 'c' });
  });
});

describe('opre File delete!', () => {
  it('deletes the file, and its watchers hear null', async () => {
    const path = join(root, 'gone.txt');
    writeFileSync(path, 'x');
    await ask(['File'], { id: '0', op: [['./gone.txt'], '$new'] });
    const id = sent.find(m => m.id === '0').re[0].match(/File:(\d+)/)[1];
    expect(await ask(['File', id, 'read'], { id: 's', op: '$sub' })).toEqual({ id: 's', re: ['x', version('x')], ty: ['Text', 'Text'], to: 'c' });
    expect(await ask(['File', id], { id: '1', op: 'delete!' })).toEqual({ id: '1', re: ['ok'], ty: ['Text'], to: 'c' });
    expect(existsSync(path)).toBe(false);
    expect(heard('s')[1]).toEqual({ id: 's', re: [null, null], ty: ['null', 'null'], to: 'c' });
    // A missing file deletes: there's nothing to remove.
    expect(await ask(['File', id], { id: '2', op: 'delete!' })).toEqual({ id: '2', re: ['ok'], ty: ['Text'], to: 'c' });
  });

  it('with if:, deletes only the version it was given', async () => {
    const path = join(root, 'kept.txt');
    writeFileSync(path, 'y');
    await ask(['File'], { id: '0k', op: [['./kept.txt'], '$new'] });
    const id = sent.find(m => m.id === '0k').re[0].match(/File:(\d+)/)[1];
    expect(await ask(['File', id], { id: '1', op: [[{ if: 'stale' }], 'delete!'] })).toEqual({ id: '1', re: ['conflict'], ty: ['Text'], to: 'c' });
    expect(existsSync(path)).toBe(true);
    expect(await ask(['File', id], { id: '2', op: [[{ if: version('y') }], 'delete!'] })).toEqual({ id: '2', re: ['ok'], ty: ['Text'], to: 'c' });
    expect(existsSync(path)).toBe(false);
  });
});
