import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// opre's own `File` (opre/file.mjs): a program's `use File`, and an actor beside it, reach
// the host's one representative for a path. The fixtures are copied to a fresh folder,
// since the tests write their files.
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const root = mkdtempSync(join(tmpdir(), 'opre-files-'));
cpSync(fixtures, root, { recursive: true });
const configPath = join(root, 'app', 'config.json');
const version = (text) => createHash('sha256').update(text).digest('hex');
const settle = () => new Promise((r) => setTimeout(r, 50));
// A change on disk reaches the watcher on the file system's time, not ours.
const until = async (check) => {
  for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 20)); }
};

const host = await start([appOf('app', { root }), appOf('two', { root })]);
const [app, two] = host.roots;
let n = 0;
const ask = (rootFile, op, ty) => host.send(rootFile, { id: String(++n), op, ...(ty && { ty }), from: 'c' });
host.run();
await settle();

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('opre File', () => {
  it('read gives the text and its version, a hash of the content', async () => {
    expect(await ask(app, 'read')).toEqual({ id: String(n), re: ['{"a":1}', version('{"a":1}')], to: 'c' });
  });

  it('a File reads as its Text', async () => {
    expect(await ask(app, 'text')).toEqual({ id: String(n), re: ['{"a":1}'], ty: ['Text'], to: 'c' });
  });

  it('a missing file reads as null', async () => {
    expect(await ask(app, 'missing')).toEqual({ id: String(n), re: [null, null], to: 'c' });
  });

  it('its metadata is read by name: its path from the app\'s root, its times ISO-8601', async () => {
    expect(await ask(app, 'meta')).toEqual({ id: String(n), re: ['/config.json', statSync(configPath).mtime.toISOString()], to: 'c' });
  });

  it('<- writes the file, and its watchers see it', async () => {
    expect(await ask(app, [['{"b":2}'], 'put!'], [['Text']])).toEqual({ id: String(n), re: ['#<:>'], ty: ['*'], to: 'c' });
    await settle();
    expect(readFileSync(configPath, 'utf8')).toBe('{"b":2}');
    expect(await ask(app, 'last')).toEqual({ id: String(n), re: ['{"b":2}'], ty: ['Text'], to: 'c' });
  });

  it('write! writes only over the version it was given', async () => {
    const before = readFileSync(configPath, 'utf8');
    expect(await ask(app, [['{"c":3}', 'stale'], 'put_if!'], [['Text', 'Text']])).toEqual({ id: String(n), re: ['conflict'], ty: ['Text'], to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe(before);
    expect(await ask(app, [['{"c":3}', version(before)], 'put_if!'], [['Text', 'Text']])).toEqual({ id: String(n), re: ['ok'], ty: ['Text'], to: 'c' });
    expect(readFileSync(configPath, 'utf8')).toBe('{"c":3}');
  });

  it('another app, naming the path from where it is, reaches the same file and its watchers', async () => {
    await ask(two, [['{"d":4}'], 'put!'], [['Text']]);
    await settle();
    expect(readFileSync(configPath, 'utf8')).toBe('{"d":4}');
    expect(await ask(app, 'last')).toEqual({ id: String(n), re: ['{"d":4}'], ty: ['Text'], to: 'c' });
  });

  it('an actor beside the app writes through the same File', async () => {
    expect(await ask(app, [['{"e":5}'], 'through_writer!'], [['Text']])).toEqual({ id: String(n), re: ['ok'], ty: ['Text'], to: 'c' });
    await settle();
    expect(readFileSync(configPath, 'utf8')).toBe('{"e":5}');
    expect(await ask(app, 'last')).toEqual({ id: String(n), re: ['{"e":5}'], ty: ['Text'], to: 'c' });
  });

  it('a change on disk reaches its watchers', async () => {
    writeFileSync(configPath, '{"f":6}');
    await until(async () => (await ask(app, 'last')).re[0] === '{"f":6}');
    expect(await ask(app, 'last')).toEqual({ id: String(n), re: ['{"f":6}'], ty: ['Text'], to: 'c' });
  });

  it('a File of a type is read and written through the type', async () => {
    expect(await ask(app, 'columns')).toEqual({ id: String(n), re: [['inbox', 'review']], ty: ['List[Text]'], to: 'c' });
    expect(await ask(app, [[['todo', 'done']], 'set_columns!'], [['List[Text]']])).toEqual({ id: String(n), re: ['#<:>'], ty: ['*'], to: 'c' });
    expect(readFileSync(join(root, 'app', 'columns'), 'utf8')).toBe('todo\ndone');
  });
});
