import { cpSync, mkdtempSync, rmSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// A `use` name is the file's own (notes/addresses-are-rooted-at-the-file-2026-12-19.md): a
// request to the file by it (`:M`, `:File:1`) goes out under the name the host knows, and its
// reply comes back from the `to` it named.
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const root = mkdtempSync(join(tmpdir(), 'plover-use-names-'));
cpSync(join(fixtures, 'app'), join(root, 'app'), { recursive: true });
const version = (text) => createHash('sha256').update(text).digest('hex');
const until = async (check) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((r) => setTimeout(r, 10));
};

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe.each(['js', 'erlang', 'rust'])('a request to a `use` name of the file, on %s', (target) => {
  let host;
  let app;
  const pushed = [];
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target, external: (msg) => pushed.push(msg) });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it("a sibling file's reply comes back from its use name", async () => {
    expect(await host.send(app, { id: '1', op: 'look', to: ':M', fr: 'c' }))
      .toEqual({ id: '1', re: 'seen', ty: 'Text', to: 'c', fr: ':M' });
  });

  it("a service's handle, held by the file, is reached through its use name", async () => {
    expect(await host.send(app, { id: '1', op: 'hold', fr: 'c' })).toEqual({ id: '1', re: '#<File:1>', ty: 'File', to: 'c' });
    expect(await host.send(app, { id: '2', op: 'read', to: ':File:1', fr: 'c' }))
      .toEqual({ id: '2', re: ['hi\n', version('hi\n')], ty: ['Text', 'Text'], to: 'c', fr: ':File:1' });
  });

  it('a subscription through its use name hears each change, until its $unsub', async () => {
    expect(await host.send(app, { id: '1', op: 'hold', fr: 'c' })).toEqual({ id: '1', re: '#<File:1>', ty: 'File', to: 'c' });
    expect(await host.send(app, { id: 's', op: '$sub', to: ':File:1:read', fr: 'c' }))
      .toEqual({ id: 's', re: ['hi\n', version('hi\n')], ty: ['Text', 'Text'], to: 'c', fr: ':File:1:read' });
    expect(await host.send(app, { id: '2', op: { 'write!': 'yo\n' }, to: ':File:1', fr: 'c' }))
      .toEqual({ id: '2', re: 'ok', ty: 'Text', to: 'c', fr: ':File:1' });
    await until(() => pushed.some(m => m.id === 's'));
    expect(pushed.filter(m => m.id === 's')).toEqual([{ id: 's', re: ['yo\n', version('yo\n')], ty: ['Text', 'Text'], to: 'c', fr: ':File:1:read' }]);
    let said = false;
    host.send(app, { id: 's', op: '$unsub', to: ':File:1:read', fr: 'c' }).then(() => { said = true; });
    expect(await host.send(app, { id: '3', op: { 'write!': 'hi\n' }, to: ':File:1', fr: 'c' }))
      .toEqual({ id: '3', re: 'ok', ty: 'Text', to: 'c', fr: ':File:1' });
    expect(said).toBe(false);
    expect(pushed.filter(m => m.id === 's')).toHaveLength(1);
  });
});
