import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// plover's own `File` (plover/file.mjs): a program's `use File`, and an actor beside it, reach
// the host's one representative for a path. The fixtures are copied to a fresh folder,
// since the tests write their files. Each test writes the content it starts from.
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const root = mkdtempSync(join(tmpdir(), 'plover-files-'));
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
const lastIs = (text) => until(async () => (await host.send(app, { id: 'w', op: 'last', fr: 'c' })).re === text);

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('plover File', () => {
  it('every way to name a path reaches one representative', async () => {
    const file = { re: '#<File:1>', ty: 'File', to: 'c' };
    // Held in a cell, by the app and by another app naming it from where it is.
    expect(await host.send(app, { id: '1', op: 'where', fr: 'c' })).toEqual({ id: '1', ...file });
    expect(await host.send(two, { id: '2', op: 'where', fr: 'c' })).toEqual({ id: '2', ...file });
    // Bound in a function; made in place, from the file system's root.
    expect(await host.send(app, { id: '3', op: 'local', fr: 'c' })).toEqual({ id: '3', ...file });
    expect(await host.send(app, { id: '4', op: { absolute: { p: configPath } }, ty: { p: 'Text' }, fr: 'c' })).toEqual({ id: '4', ...file });
    // By an actor beside the app.
    expect(await host.send(app, { id: '5', op: 'writer_where', fr: 'c' })).toEqual({ id: '5', ...file });
  });

  it('read gives the text and its version, a hash of the content', async () => {
    writeFileSync(configPath, '{"a":1}');
    expect(await host.send(app, { id: '1', op: 'read', fr: 'c' }))
      .toEqual({ id: '1', re: ['{"a":1}', version('{"a":1}')], ty: ['Text', 'Text'], to: 'c' });
  });

  it('a File reads as its Text', async () => {
    writeFileSync(configPath, '{"a":1}');
    expect(await host.send(app, { id: '1', op: 'text', fr: 'c' })).toEqual({ id: '1', re: '{"a":1}', ty: 'Text', to: 'c' });
  });

  it('text reaches a program as it is on disk, \\, \\\\ and #< included, and goes back as it came', async () => {
    const text = 'one \\ two \\\\ three #<four>';
    // On the wire a Text is escaped: \\ as \\\\, #< as \\#< (notes/plover-text-and-addresses-2026-11-27.md).
    const wire = 'one \\\\ two \\\\\\\\ three \\#<four>';
    writeFileSync(configPath, text);
    expect(await host.send(app, { id: '1', op: 'text', fr: 'c' })).toEqual({ id: '1', re: wire, ty: 'Text', to: 'c' });
    writeFileSync(configPath, '');
    await host.send(app, { id: '2', op: { 'put!': wire }, ty: 'Text', fr: 'c' });
    await until(() => readFileSync(configPath, 'utf8') !== '');
    expect(readFileSync(configPath, 'utf8')).toBe(text);
  });

  it('a missing file reads as null', async () => {
    expect(await host.send(app, { id: '1', op: 'missing', fr: 'c' })).toEqual({ id: '1', re: [null, null], ty: ['null', 'null'], to: 'c' });
  });

  it('a file outside the app is reached by its absolute path', async () => {
    const outside = join(root, 'outside.txt');
    writeFileSync(outside, 'beyond');
    expect(await host.send(app, { id: '1', op: { outside: { p: outside } }, ty: { p: 'Text' }, fr: 'c' }))
      .toEqual({ id: '1', re: 'beyond', ty: 'Text', to: 'c' });
  });

  it('its metadata is read by name: its absolute path, its times ISO-8601', async () => {
    writeFileSync(configPath, '{"a":1}');
    expect(await host.send(app, { id: '1', op: 'meta', fr: 'c' }))
      .toEqual({ id: '1', re: [configPath, statSync(configPath).mtime.toISOString()], ty: ['Text', 'Text'], to: 'c' });
    expect(await host.send(app, { id: '2', op: 'created', fr: 'c' }))
      .toEqual({ id: '2', re: statSync(configPath).birthtime.toISOString(), ty: 'Text', to: 'c' });
  });

  it('its path is the same, whichever app asks', async () => {
    writeFileSync(configPath, '{"a":1}');
    expect(await host.send(two, { id: '1', op: 'path', fr: 'c' })).toEqual({ id: '1', re: configPath, ty: 'Text', to: 'c' });
  });

  it('<- writes the file whole, by a rename, and its watchers see it', async () => {
    expect(await host.send(app, { id: '1', op: { 'put!': '{"b":2}' }, ty: 'Text', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    // One-way: the program goes on, and the write lands.
    await until(() => readFileSync(configPath, 'utf8') === '{"b":2}');
    expect(readFileSync(configPath, 'utf8')).toBe('{"b":2}');
    // Its temp file, beside it under a dot name, is gone.
    expect(readdirSync(dirname(configPath)).filter((n) => n.endsWith('.tmp'))).toEqual([]);
    await lastIs('{"b":2}');
    expect(await host.send(app, { id: '2', op: 'last', fr: 'c' })).toEqual({ id: '2', re: '{"b":2}', ty: 'Text', to: 'c' });
  });

  it('<-- waits for the write: the file holds it when the program replies', async () => {
    expect(await host.send(app, { id: '1', op: { 'putWaits!': '{"w":1}' }, ty: 'Text', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"w":1}');
  });

  it('write! writes only over the version it was given', async () => {
    writeFileSync(configPath, '{"b":2}');
    expect(await host.send(app, { id: '1', op: { 'put_if!': ['{"c":3}', 'stale'] }, ty: ['Text', 'Text'], fr: 'c' }))
      .toEqual({ id: '1', re: 'conflict', ty: 'Text', to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"b":2}');
    expect(await host.send(app, { id: '2', op: { 'put_if!': ['{"c":3}', version('{"b":2}')] }, ty: ['Text', 'Text'], fr: 'c' }))
      .toEqual({ id: '2', re: 'ok', ty: 'Text', to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"c":3}');
  });

  it('another app, naming the path from where it is, reaches the same file and its watchers', async () => {
    expect(await host.send(two, { id: '1', op: { 'put!': '{"d":4}' }, ty: 'Text', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    await until(() => readFileSync(configPath, 'utf8') === '{"d":4}');
    expect(readFileSync(configPath, 'utf8')).toBe('{"d":4}');
    await lastIs('{"d":4}');
    expect(await host.send(app, { id: '2', op: 'last', fr: 'c' })).toEqual({ id: '2', re: '{"d":4}', ty: 'Text', to: 'c' });
  });

  it('an actor beside the app writes through the same File', async () => {
    expect(await host.send(app, { id: '1', op: { 'through_writer!': '{"e":5}' }, ty: 'Text', fr: 'c' }))
      .toEqual({ id: '1', re: 'ok', ty: 'Text', to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"e":5}');
    await lastIs('{"e":5}');
    expect(await host.send(app, { id: '2', op: 'last', fr: 'c' })).toEqual({ id: '2', re: '{"e":5}', ty: 'Text', to: 'c' });
  });

  it('a change on disk reaches its watchers', async () => {
    writeFileSync(configPath, '{"f":6}');
    await lastIs('{"f":6}');
    expect(await host.send(app, { id: '1', op: 'last', fr: 'c' })).toEqual({ id: '1', re: '{"f":6}', ty: 'Text', to: 'c' });
  });

  it('a File of a type is read and written through the type', async () => {
    writeFileSync(join(root, 'app', 'columns'), 'inbox\nreview');
    expect(await host.send(app, { id: '1', op: 'columns', fr: 'c' })).toEqual({ id: '1', re: ['inbox', 'review'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' });
    expect(await host.send(app, { id: '2', op: { 'set_columns!': ['todo', 'done'] }, ty: ['%t', 'List', ['Text', 'Text']], fr: 'c' }))
      .toEqual({ id: '2', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(root, 'app', 'columns'), 'utf8')).toBe('todo\ndone');
  });
});
