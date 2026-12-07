import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// opre's own `File` (opre/file.mjs): a program's `use File`, and an actor beside it, reach
// the host's one representative for a path. The fixtures are copied to a fresh folder,
// since the tests write their files. Each test writes the content it starts from.
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const root = mkdtempSync(join(tmpdir(), 'opre-files-'));
cpSync(fixtures, root, { recursive: true });
const configPath = join(root, 'app', 'config.json');
const version = (text) => createHash('sha256').update(text).digest('hex');
// A change reaches a watcher on the file system's time, not ours: wait for it to show.
const until = async (check) => {
  for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 20)); }
};

const host = await start([appOf('app', { root }), appOf('two', { root })]);
const [app, two] = host.roots;
// What the app's watcher last saw, `last`, once it's `text`.
const lastIs = (text) => until(async () => (await host.send(app, { id: 'w', op: 'last', from: 'c' })).re[0] === text);

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('opre File', () => {
  it('every way to name a path reaches one representative', async () => {
    const file = { re: ['#<File:1>'], ty: ['File'], to: 'c' };
    // Held in a cell, by the app and by another app naming it from where it is.
    expect(await host.send(app, { id: '1', op: 'where', from: 'c' })).toEqual({ id: '1', ...file });
    expect(await host.send(two, { id: '2', op: 'where', from: 'c' })).toEqual({ id: '2', ...file });
    // Bound in a function; made in place, from the app's root.
    expect(await host.send(app, { id: '3', op: 'local', from: 'c' })).toEqual({ id: '3', ...file });
    expect(await host.send(app, { id: '4', op: 'rooted', from: 'c' })).toEqual({ id: '4', ...file });
    // By an actor beside the app.
    expect(await host.send(app, { id: '5', op: 'writer_where', from: 'c' })).toEqual({ id: '5', ...file });
  });

  it('read gives the text and its version, a hash of the content', async () => {
    writeFileSync(configPath, '{"a":1}');
    expect(await host.send(app, { id: '1', op: 'read', from: 'c' }))
      .toEqual({ id: '1', re: ['{"a":1}', version('{"a":1}')], ty: ['Text', 'Text'], to: 'c' });
  });

  it('a File reads as its Text', async () => {
    writeFileSync(configPath, '{"a":1}');
    expect(await host.send(app, { id: '1', op: 'text', from: 'c' })).toEqual({ id: '1', re: ['{"a":1}'], ty: ['Text'], to: 'c' });
  });

  it('text reaches a program as it is on disk, \\, \\\\ and #< included, and goes back as it came', async () => {
    const text = 'one \\ two \\\\ three #<four>';
    // On the wire a Text is escaped: \\ as \\\\, #< as \\#< (notes/opre-text-and-addresses-2026-11-27.md).
    const wire = 'one \\\\ two \\\\\\\\ three \\#<four>';
    writeFileSync(configPath, text);
    expect(await host.send(app, { id: '1', op: 'text', from: 'c' })).toEqual({ id: '1', re: [wire], ty: ['Text'], to: 'c' });
    writeFileSync(configPath, '');
    await host.send(app, { id: '2', op: [[wire], 'put!'], ty: [['Text']], from: 'c' });
    await until(() => readFileSync(configPath, 'utf8') !== '');
    expect(readFileSync(configPath, 'utf8')).toBe(text);
  });

  it('a missing file reads as null', async () => {
    expect(await host.send(app, { id: '1', op: 'missing', from: 'c' })).toEqual({ id: '1', re: [null, null], ty: ['null', 'null'], to: 'c' });
  });

  it('its metadata is read by name: its path from the app\'s root, its times ISO-8601', async () => {
    writeFileSync(configPath, '{"a":1}');
    expect(await host.send(app, { id: '1', op: 'meta', from: 'c' }))
      .toEqual({ id: '1', re: ['/config.json', statSync(configPath).mtime.toISOString()], ty: ['Text', 'Text'], to: 'c' });
    expect(await host.send(app, { id: '2', op: 'created', from: 'c' }))
      .toEqual({ id: '2', re: [statSync(configPath).birthtime.toISOString()], ty: ['Text'], to: 'c' });
  });

  it('its path is from the root of the app that asks', async () => {
    writeFileSync(configPath, '{"a":1}');
    expect(await host.send(two, { id: '1', op: 'path', from: 'c' })).toEqual({ id: '1', re: ['/../app/config.json'], ty: ['Text'], to: 'c' });
  });

  it('<- writes the file whole, by a rename, and its watchers see it', async () => {
    expect(await host.send(app, { id: '1', op: [['{"b":2}'], 'put!'], ty: [['Text']], from: 'c' }))
      .toEqual({ id: '1', re: ['#<:>'], ty: ['*'], to: 'c' });
    // One-way: the program goes on, and the write lands.
    await until(() => readFileSync(configPath, 'utf8') === '{"b":2}');
    expect(readFileSync(configPath, 'utf8')).toBe('{"b":2}');
    // Its temp file, beside it under a dot name, is gone.
    expect(readdirSync(dirname(configPath)).filter((n) => n.endsWith('.tmp'))).toEqual([]);
    await lastIs('{"b":2}');
    expect(await host.send(app, { id: '2', op: 'last', from: 'c' })).toEqual({ id: '2', re: ['{"b":2}'], ty: ['Text'], to: 'c' });
  });

  it('<-- waits for the write: the file holds it when the program replies', async () => {
    expect(await host.send(app, { id: '1', op: [['{"w":1}'], 'putWaits!'], ty: [['Text']], from: 'c' }))
      .toEqual({ id: '1', re: ['#<:>'], ty: ['*'], to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"w":1}');
  });

  it('write! writes only over the version it was given', async () => {
    writeFileSync(configPath, '{"b":2}');
    expect(await host.send(app, { id: '1', op: [['{"c":3}', 'stale'], 'put_if!'], ty: [['Text', 'Text']], from: 'c' }))
      .toEqual({ id: '1', re: ['conflict'], ty: ['Text'], to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"b":2}');
    expect(await host.send(app, { id: '2', op: [['{"c":3}', version('{"b":2}')], 'put_if!'], ty: [['Text', 'Text']], from: 'c' }))
      .toEqual({ id: '2', re: ['ok'], ty: ['Text'], to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"c":3}');
  });

  it('another app, naming the path from where it is, reaches the same file and its watchers', async () => {
    expect(await host.send(two, { id: '1', op: [['{"d":4}'], 'put!'], ty: [['Text']], from: 'c' }))
      .toEqual({ id: '1', re: ['#<:>'], ty: ['*'], to: 'c' });
    await until(() => readFileSync(configPath, 'utf8') === '{"d":4}');
    expect(readFileSync(configPath, 'utf8')).toBe('{"d":4}');
    await lastIs('{"d":4}');
    expect(await host.send(app, { id: '2', op: 'last', from: 'c' })).toEqual({ id: '2', re: ['{"d":4}'], ty: ['Text'], to: 'c' });
  });

  it('an actor beside the app writes through the same File', async () => {
    expect(await host.send(app, { id: '1', op: [['{"e":5}'], 'through_writer!'], ty: [['Text']], from: 'c' }))
      .toEqual({ id: '1', re: ['ok'], ty: ['Text'], to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"e":5}');
    await lastIs('{"e":5}');
    expect(await host.send(app, { id: '2', op: 'last', from: 'c' })).toEqual({ id: '2', re: ['{"e":5}'], ty: ['Text'], to: 'c' });
  });

  it('a change on disk reaches its watchers', async () => {
    writeFileSync(configPath, '{"f":6}');
    await lastIs('{"f":6}');
    expect(await host.send(app, { id: '1', op: 'last', from: 'c' })).toEqual({ id: '1', re: ['{"f":6}'], ty: ['Text'], to: 'c' });
  });

  it('a File of a type is read and written through the type', async () => {
    writeFileSync(join(root, 'app', 'columns'), 'inbox\nreview');
    expect(await host.send(app, { id: '1', op: 'columns', from: 'c' })).toEqual({ id: '1', re: [['inbox', 'review']], ty: [['%t', 'List', ['Text']]], to: 'c' });
    expect(await host.send(app, { id: '2', op: [[['todo', 'done']], 'set_columns!'], ty: [[['%t', 'List', ['Text']]]], from: 'c' }))
      .toEqual({ id: '2', re: ['#<:>'], ty: ['*'], to: 'c' });
    expect(readFileSync(join(root, 'app', 'columns'), 'utf8')).toBe('todo\ndone');
  });
});
