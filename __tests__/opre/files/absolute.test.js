import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// `/` in File and Dir is the file system's root (notes/file-and-dir-absolute-paths-2026-12-16.md):
// a program reaches a folder outside its app by its absolute path, on every target (the host
// answers File and Dir, whatever an actor's language). The app is copied to a fresh folder, with
// folders beside it outside the app: one to read, one for each target's writes.
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const root = mkdtempSync(join(tmpdir(), 'opre-absolute-'));
cpSync(join(fixtures, 'absolute'), join(root, 'absolute'), { recursive: true });
const far = join(root, 'far');
mkdirSync(far);

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe.each(['js', 'erlang', 'rust'])('an absolute path on %s', (target) => {
  let host;
  let app;
  beforeAll(async () => {
    writeFileSync(join(far, 'one.txt'), 'one');
    writeFileSync(join(far, 'two.txt'), 'two');
    mkdirSync(join(root, target));
    host = await start([appOf('absolute', { root })], { target });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('reads a file outside the app', async () => {
    expect(await host.send(app, { id: '1', op: [[{ p: join(far, 'one.txt') }], 'read'], ty: { p: 'Text' }, fr: 'c' }))
      .toEqual({ id: '1', re: 'one', ty: 'Text', to: 'c' });
  });

  it('writes a file outside the app', async () => {
    const file = join(root, target, 'written.txt');
    expect(await host.send(app, { id: '2', op: [[{ p: file, t: 'written' }], 'write!'], ty: { p: 'Text', t: 'Text' }, fr: 'c' }))
      .toEqual({ id: '2', re: 'ok', ty: 'Text', to: 'c' });
    expect(readFileSync(file, 'utf8')).toBe('written');
  });

  it('a Dir of a glob outside the app names its files', async () => {
    expect(await host.send(app, { id: '3', op: [[{ g: `${far}/*.txt` }], 'names'], ty: { g: 'Text' }, fr: 'c' }))
      .toEqual({ id: '3', re: ['one.txt', 'two.txt'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' });
  });

  it('a file\'s path is its absolute path', async () => {
    expect(await host.send(app, { id: '4', op: [[{ p: join(far, 'one.txt') }], 'path'], ty: { p: 'Text' }, fr: 'c' }))
      .toEqual({ id: '4', re: join(far, 'one.txt'), ty: 'Text', to: 'c' });
  });
});
