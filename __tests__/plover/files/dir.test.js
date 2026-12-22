import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { join } from 'path';
import { appOf, start } from '../../../plover/host.mjs';

// plover's own `Dir` (plover/dir.mjs), beside its `File`, spoken to through the host, as an
// actor of the app speaks to it: each message whole, to the host's address, and each reply
// whole, from the address it answers (notes/dir-names-entries-and-path-2026-12-01.md). The
// app is a fresh folder with a root that does nothing; the messages are sent within it, so a
// relative path is the app's. A subscription's first reply answers; what it hears after
// comes out of the host, to `c`.
const root = mkdtempSync(join(tmpdir(), 'plover-dir-'));
const appDir = join(root, 'app');
const tickets = join(appDir, 'tickets');
const outside = join(root, 'outside');
const version = (text) => createHash('sha256').update(text).digest('hex');

mkdirSync(join(tickets, 'old'), { recursive: true });
mkdirSync(outside);
writeFileSync(join(outside, 'far.txt'), 'far');
writeFileSync(join(appDir, '__main__.bv'), '@f = () -> 1\n');
writeFileSync(join(tickets, 'b.md'), '# B\n');
writeFileSync(join(tickets, 'a.md'), '# A\n');
writeFileSync(join(tickets, 'notes.txt'), 'not a ticket');
writeFileSync(join(tickets, '.draft.md'), 'a dot file');
writeFileSync(join(tickets, 'old', 'c.md'), '# C\n');
writeFileSync(join(appDir, 'gone.txt'), 'x');
writeFileSync(join(appDir, 'kept.txt'), 'y');
writeFileSync(join(appDir, 'quiet.txt'), 'z');

const pushed = [];
const host = await start([appOf('app', { root })], { external: (msg) => pushed.push(msg) });
const [app] = host.roots;
// A change reaches a watcher on the file system's time, not ours: wait for it to show.
const until = async (check) => {
  for (let i = 0; i < 100; i++) { if (check()) return; await new Promise((r) => setTimeout(r, 20)); }
};

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('plover File delete!', () => {
  it('deletes the file, and its watchers hear null', async () => {
    expect(await host.send(app, { id: '1', op: { $new: './gone.txt' }, to: 'File', fr: 'c' }))
      .toEqual({ id: '1', re: '#<File:1>', ty: 'File', to: 'c', fr: 'File' });
    expect(await host.send(app, { id: 's', op: '$sub', to: 'File:1:read', fr: 'c' }))
      .toEqual({ id: 's', re: ['x', version('x')], ty: ['Text', 'Text'], to: 'c', fr: 'File:1:read' });
    expect(await host.send(app, { id: '2', op: 'delete!', to: 'File:1', fr: 'c' }))
      .toEqual({ id: '2', re: 'ok', ty: 'Text', to: 'c', fr: 'File:1' });
    expect(existsSync(join(appDir, 'gone.txt'))).toBe(false);
    expect(pushed).toContainEqual({ id: 's', re: [null, null], ty: ['null', 'null'], to: 'c', fr: 'File:1:read' });
    // A missing file deletes: there's nothing to remove.
    expect(await host.send(app, { id: '3', op: 'delete!', to: 'File:1', fr: 'c' }))
      .toEqual({ id: '3', re: 'ok', ty: 'Text', to: 'c', fr: 'File:1' });
  });

  it('with if:, deletes only the version it was given', async () => {
    expect(await host.send(app, { id: '1', op: { $new: './kept.txt' }, to: 'File', fr: 'c' }))
      .toEqual({ id: '1', re: '#<File:2>', ty: 'File', to: 'c', fr: 'File' });
    expect(await host.send(app, { id: '2', op: { 'delete!': { if: 'stale' } }, to: 'File:2', fr: 'c' }))
      .toEqual({ id: '2', re: 'conflict', ty: 'Text', to: 'c', fr: 'File:2' });
    expect(existsSync(join(appDir, 'kept.txt'))).toBe(true);
    expect(await host.send(app, { id: '3', op: { 'delete!': { if: version('y') } }, to: 'File:2', fr: 'c' }))
      .toEqual({ id: '3', re: 'ok', ty: 'Text', to: 'c', fr: 'File:2' });
    expect(existsSync(join(appDir, 'kept.txt'))).toBe(false);
  });
});

describe('plover Dir', () => {
  it('a glob gives its Dir and its base, its absolute path', async () => {
    expect(await host.send(app, { id: '1', op: { $new: './tickets/*.md' }, to: 'Dir', fr: 'c' }))
      .toEqual({ id: '1', re: ['#<Dir:1>', { path: tickets }], ty: ['Dir', { path: 'Text' }], to: 'c', fr: 'Dir' });
    // The same glob from the file system's root is the same Dir; another glob is another.
    expect(await host.send(app, { id: '2', op: { $new: `${tickets}/*.md` }, to: 'Dir', fr: 'c' }))
      .toEqual({ id: '2', re: ['#<Dir:1>', { path: tickets }], ty: ['Dir', { path: 'Text' }], to: 'c', fr: 'Dir' });
    expect(await host.send(app, { id: '3', op: { $new: './tickets/**/*.md' }, to: 'Dir', fr: 'c' }))
      .toEqual({ id: '3', re: ['#<Dir:2>', { path: tickets }], ty: ['Dir', { path: 'Text' }], to: 'c', fr: 'Dir' });
    expect(await host.send(app, { id: '4', op: 'path', to: 'Dir:1', fr: 'c' }))
      .toEqual({ id: '4', re: tickets, ty: 'Text', to: 'c', fr: 'Dir:1' });
  });

  it('a glob outside the app names the files there', async () => {
    expect(await host.send(app, { id: '1', op: { $new: `${outside}/*.txt` }, to: 'Dir', fr: 'c' }))
      .toEqual({ id: '1', re: ['#<Dir:3>', { path: outside }], ty: ['Dir', { path: 'Text' }], to: 'c', fr: 'Dir' });
    expect(await host.send(app, { id: '2', op: 'names', to: 'Dir:3', fr: 'c' }))
      .toEqual({ id: '2', re: 'far.txt', ty: ['%t', 'List', 'Text'], to: 'c', fr: 'Dir:3' });
  });

  it('a glob with no wildcard, or one that climbs after it, is no Dir', async () => {
    expect(await host.send(app, { id: '1', op: { $new: './tickets/a.md' }, to: 'Dir', fr: 'c' }))
      .toEqual({ id: '1', ex: { $new: 'path' }, to: 'c', fr: 'Dir' });
    expect(await host.send(app, { id: '2', op: { $new: './*/../x' }, to: 'Dir', fr: 'c' }))
      .toEqual({ id: '2', ex: { $new: 'path' }, to: 'c', fr: 'Dir' });
    expect(await host.send(app, { id: '3', op: { $new: 'tickets/*' }, to: 'Dir', fr: 'c' }))
      .toEqual({ id: '3', ex: { $new: 'path' }, to: 'c', fr: 'Dir' });
  });

  it('names are the files the glob matches, from its base, sorted', async () => {
    expect(await host.send(app, { id: '1', op: 'names', to: 'Dir:1', fr: 'c' }))
      .toEqual({ id: '1', re: ['a.md', 'b.md'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c', fr: 'Dir:1' });
    expect(await host.send(app, { id: '2', op: 'names', to: 'Dir:2', fr: 'c' }))
      .toEqual({ id: '2', re: ['a.md', 'b.md', 'old/c.md'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c', fr: 'Dir:2' });
  });

  it('an entry is the File of its path', async () => {
    expect(await host.send(app, { id: '1', op: 'read', to: 'Dir:1:[a.md]', fr: 'c' }))
      .toEqual({ id: '1', re: ['# A\n', version('# A\n')], ty: ['Text', 'Text'], to: 'c', fr: 'Dir:1:[a.md]' });
    // The File named directly is the same representative.
    expect(await host.send(app, { id: '2', op: { $new: './tickets/a.md' }, to: 'File', fr: 'c' }))
      .toEqual({ id: '2', re: '#<File:3>', ty: 'File', to: 'c', fr: 'File' });
    expect(await host.send(app, { id: '3', op: 'read', to: 'Dir:1:[zz.md]', fr: 'c' }))
      .toEqual({ id: '3', re: [null, null], ty: ['null', 'null'], to: 'c', fr: 'Dir:1:[zz.md]' });
    // A key holding a colon is quoted with its brackets.
    expect(await host.send(app, { id: '4', op: 'read', to: "Dir:1:'[a:b.md]'", fr: 'c' }))
      .toEqual({ id: '4', re: [null, null], ty: ['null', 'null'], to: 'c', fr: "Dir:1:'[a:b.md]'" });
  });

  it('a key the glob can\'t match is no entry; a `*` doesn\'t match a dot file', async () => {
    expect(await host.send(app, { id: '1', op: 'read', to: 'Dir:1:[notes.txt]', fr: 'c' }))
      .toEqual({ id: '1', ex: { read: 'key' }, to: 'c', fr: 'Dir:1:[notes.txt]' });
    expect(await host.send(app, { id: '2', op: 'read', to: 'Dir:1:[old/c.md]', fr: 'c' }))
      .toEqual({ id: '2', ex: { read: 'key' }, to: 'c', fr: 'Dir:1:[old/c.md]' });
    expect(await host.send(app, { id: '3', op: 'read', to: 'Dir:2:[../x.md]', fr: 'c' }))
      .toEqual({ id: '3', ex: { read: 'key' }, to: 'c', fr: 'Dir:2:[../x.md]' });
    expect(await host.send(app, { id: '4', op: { 'write!': ['x', {}] }, to: 'Dir:1:[n.txt]', fr: 'c' }))
      .toEqual({ id: '4', ex: { 'write!': 'key' }, to: 'c', fr: 'Dir:1:[n.txt]' });
    expect(existsSync(join(tickets, 'n.txt'))).toBe(false);
    expect(await host.send(app, { id: '5', op: 'read', to: 'Dir:1:[.draft.md]', fr: 'c' }))
      .toEqual({ id: '5', ex: { read: 'key' }, to: 'c', fr: 'Dir:1:[.draft.md]' });
  });

  it('writing an entry creates it, and the folders its key names', async () => {
    expect(await host.send(app, { id: '1', op: { 'write!': ['# D\n', { if: null }] }, to: 'Dir:2:[new/deep/d.md]', fr: 'c' }))
      .toEqual({ id: '1', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:2:[new/deep/d.md]' });
    expect(readFileSync(join(tickets, 'new', 'deep', 'd.md'), 'utf8')).toBe('# D\n');
    // Only if absent: it is there now.
    expect(await host.send(app, { id: '2', op: { 'write!': ['# E\n', { if: null }] }, to: 'Dir:2:[new/deep/d.md]', fr: 'c' }))
      .toEqual({ id: '2', re: 'conflict', ty: 'Text', to: 'c', fr: 'Dir:2:[new/deep/d.md]' });
    rmSync(join(tickets, 'new'), { recursive: true });
  });

  // A create and a delete through the Dir reach its watchers at once; one on disk, on the file
  // system's time (the change on disk below).
  it('a watcher of names hears them now, and again on a create or delete', async () => {
    expect(await host.send(app, { id: 'n', op: '$sub', to: 'Dir:1:names', fr: 'c' }))
      .toEqual({ id: 'n', re: ['a.md', 'b.md'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c', fr: 'Dir:1:names' });
    expect(await host.send(app, { id: 'e', op: { 'write!': ['# E\n', { if: null }] }, to: 'Dir:1:[e.md]', fr: 'c' }))
      .toEqual({ id: 'e', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[e.md]' });
    expect(pushed.filter(m => m.id === 'n')).toEqual([{ id: 'n', re: ['a.md', 'b.md', 'e.md'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c', fr: 'Dir:1:names' }]);
    expect(await host.send(app, { id: 'd', op: 'delete!', to: 'Dir:1:[e.md]', fr: 'c' }))
      .toEqual({ id: 'd', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[e.md]' });
    expect(pushed.filter(m => m.id === 'n')[1]).toEqual({ id: 'n', re: ['a.md', 'b.md'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c', fr: 'Dir:1:names' });
  });

  it('a $sub. to names hears nothing now, then each create or delete', async () => {
    const first = host.send(app, { id: 'm', op: '$sub.', to: 'Dir:1:names', fr: 'c' });
    expect(await host.send(app, { id: 'e', op: { 'write!': ['# E\n', { if: null }] }, to: 'Dir:1:[e.md]', fr: 'c' }))
      .toEqual({ id: 'e', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[e.md]' });
    expect(await first).toEqual({ id: 'm', re: ['a.md', 'b.md', 'e.md'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c', fr: 'Dir:1:names' });
    expect(await host.send(app, { id: 'd', op: 'delete!', to: 'Dir:1:[e.md]', fr: 'c' }))
      .toEqual({ id: 'd', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[e.md]' });
    host.send(app, { id: 'm', op: '$unsub', to: 'Dir:1:names', fr: 'c' });
  });

  it('a $sub to the Dir fails: a change has no value now', async () => {
    expect(await host.send(app, { id: 'v', op: '$sub', to: 'Dir:1', fr: 'c' }))
      .toEqual({ id: 'v', ex: { $sub: 'unhandled' }, to: 'c', fr: 'Dir:1' });
  });

  it('a watcher of the Dir hears each entry that changes, and null once it\'s deleted', async () => {
    // A \`$sub.\`: its first reply is the first change.
    const first = host.send(app, { id: 'w', op: '$sub.', to: 'Dir:2', fr: 'c' });
    expect(await host.send(app, { id: 's', op: { 'write!': '# C2\n' }, to: 'Dir:2:[old/c.md]', fr: 'c' }))
      .toEqual({ id: 's', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:2:[old/c.md]' });
    expect(await first).toEqual({ id: 'w', re: ['old/c.md', '# C2\n'], ty: ['Text', 'Text'], to: 'c', fr: 'Dir:2' });
    expect(await host.send(app, { id: 'd', op: 'delete!', to: 'Dir:2:[old/c.md]', fr: 'c' }))
      .toEqual({ id: 'd', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:2:[old/c.md]' });
    await until(() => pushed.some(m => m.id === 'w'));
    expect(pushed.filter(m => m.id === 'w')[0]).toEqual({ id: 'w', re: ['old/c.md', null], ty: ['Text', 'null'], to: 'c', fr: 'Dir:2' });
  });

  it('a change on disk reaches the Dir\'s watchers', async () => {
    const first = host.send(app, { id: 'x', op: '$sub.', to: 'Dir:1', fr: 'c' });
    await new Promise((r) => setTimeout(r, 20));
    writeFileSync(join(tickets, 'b.md'), '# B2\n');
    expect(await first).toEqual({ id: 'x', re: ['b.md', '# B2\n'], ty: ['Text', 'Text'], to: 'c', fr: 'Dir:1' });
  });

  // An entry's File keeps what it last saw; a change on disk reaches the Dir by its own watch.
  // A write through the Dir of the text the File last saw still changes the entry.
  it('a write through the Dir after a change on disk reaches its watchers at once', async () => {
    expect(await host.send(app, { id: '1', op: { 'write!': '# A1\n' }, to: 'Dir:1:[a.md]', fr: 'c' }))
      .toEqual({ id: '1', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[a.md]' });
    const first = host.send(app, { id: 'z', op: '$sub.', to: 'Dir:1', fr: 'c' });
    await new Promise((r) => setTimeout(r, 20));
    writeFileSync(join(tickets, 'a.md'), '# A2\n');
    expect(await first).toEqual({ id: 'z', re: ['a.md', '# A2\n'], ty: ['Text', 'Text'], to: 'c', fr: 'Dir:1' });
    expect(await host.send(app, { id: '2', op: { 'write!': '# A1\n' }, to: 'Dir:1:[a.md]', fr: 'c' }))
      .toEqual({ id: '2', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[a.md]' });
    expect(pushed.filter(m => m.id === 'z')).toEqual([{ id: 'z', re: ['a.md', '# A1\n'], ty: ['Text', 'Text'], to: 'c', fr: 'Dir:1' }]);
    host.send(app, { id: 'z', op: '$unsub', to: 'Dir:1', fr: 'c' });
  });

  it('a watcher of names that ends its subscription hears no more', async () => {
    expect(await host.send(app, { id: 'n2', op: '$sub', to: 'Dir:1:names', fr: 'c' }))
      .toEqual({ id: 'n2', re: ['a.md', 'b.md'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c', fr: 'Dir:1:names' });
    let said = false;
    host.send(app, { id: 'n2', op: '$unsub', to: 'Dir:1:names', fr: 'c' }).then(() => { said = true; });
    expect(await host.send(app, { id: 'f', op: { 'write!': ['# F\n', { if: null }] }, to: 'Dir:1:[f.md]', fr: 'c' }))
      .toEqual({ id: 'f', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[f.md]' });
    expect(said).toBe(false);
    expect(pushed.filter(m => m.id === 'n2')).toEqual([]);
    expect(await host.send(app, { id: 'n2', op: '$unsub', to: 'Dir:1:names', fr: 'c' }))
      .toEqual({ id: 'n2', ex: { $unsub: 'unhandled' }, to: 'c', fr: 'Dir:1:names' });
  });

  it('a watcher of the Dir that ends its subscription hears no more', async () => {
    let said = false;
    host.send(app, { id: 'y', op: '$sub.', to: 'Dir:1', fr: 'c' });
    host.send(app, { id: 'y', op: '$unsub', to: 'Dir:1', fr: 'c' }).then(() => { said = true; });
    expect(await host.send(app, { id: 'g', op: { 'write!': '# F2\n' }, to: 'Dir:1:[f.md]', fr: 'c' }))
      .toEqual({ id: 'g', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[f.md]' });
    expect(said).toBe(false);
    expect(pushed.filter(m => m.id === 'y')).toEqual([]);
    expect(await host.send(app, { id: 'y', op: '$unsub', to: 'Dir:1', fr: 'c' }))
      .toEqual({ id: 'y', ex: { $unsub: 'unhandled' }, to: 'c', fr: 'Dir:1' });
  });

  it('an entry\'s watcher that ends its subscription hears no more', async () => {
    expect(await host.send(app, { id: 'r', op: '$sub', to: 'Dir:1:[f.md]:read', fr: 'c' }))
      .toEqual({ id: 'r', re: ['# F2\n', version('# F2\n')], ty: ['Text', 'Text'], to: 'c', fr: 'Dir:1:[f.md]:read' });
    let said = false;
    host.send(app, { id: 'r', op: '$unsub', to: 'Dir:1:[f.md]:read', fr: 'c' }).then(() => { said = true; });
    expect(await host.send(app, { id: 'h', op: 'delete!', to: 'Dir:1:[f.md]', fr: 'c' }))
      .toEqual({ id: 'h', re: 'ok', ty: 'Text', to: 'c', fr: 'Dir:1:[f.md]' });
    expect(said).toBe(false);
    expect(pushed.filter(m => m.id === 'r')).toEqual([]);
  });
});

// `$unsub` names a subscription by its id, its `to` and its sender: that one hears no more,
// and nothing is replied. One that names none isn't there. notes/reactive-reads-2026-12-04.md.
describe('plover File $unsub', () => {
  it('a watcher that ends its subscription hears no more', async () => {
    // Its number is the host's count of files so far: read from its address.
    const made = await host.send(app, { id: '1', op: { $new: './quiet.txt' }, to: 'File', fr: 'c' });
    const file = made.re.slice(2, -1);
    expect(await host.send(app, { id: 'q', op: '$sub', to: `${file}:read`, fr: 'c' }))
      .toEqual({ id: 'q', re: ['z', version('z')], ty: ['Text', 'Text'], to: 'c', fr: `${file}:read` });
    let said = false;
    host.send(app, { id: 'q', op: '$unsub', to: `${file}:read`, fr: 'c' }).then(() => { said = true; });
    expect(await host.send(app, { id: '2', op: { 'write!': 'zz' }, to: file, fr: 'c' }))
      .toEqual({ id: '2', re: 'ok', ty: 'Text', to: 'c', fr: file });
    expect(said).toBe(false);
    expect(pushed.filter(m => m.id === 'q')).toEqual([]);
    expect(await host.send(app, { id: 'q', op: '$unsub', to: `${file}:read`, fr: 'c' }))
      .toEqual({ id: 'q', ex: { $unsub: 'unhandled' }, to: 'c', fr: `${file}:read` });
  });
});

// `$sub.` on a File's read: every change, and nothing now. notes/sub-quiet-2026-12-05.md.
describe('plover File $sub.', () => {
  it('hears nothing now, then each change', async () => {
    const made = await host.send(app, { id: '1', op: { $new: './later.txt' }, to: 'File', fr: 'c' });
    const file = made.re.slice(2, -1);
    const first = host.send(app, { id: 'l', op: '$sub.', to: `${file}:read`, fr: 'c' });
    expect(await host.send(app, { id: '2', op: { 'write!': 'a' }, to: file, fr: 'c' }))
      .toEqual({ id: '2', re: 'ok', ty: 'Text', to: 'c', fr: file });
    expect(await first).toEqual({ id: 'l', re: ['a', version('a')], ty: ['Text', 'Text'], to: 'c', fr: `${file}:read` });
    host.send(app, { id: 'l', op: '$unsub', to: `${file}:read`, fr: 'c' });
  });
});
