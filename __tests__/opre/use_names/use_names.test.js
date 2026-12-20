import { cpSync, mkdtempSync, rmSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// A `use` name is the file's own (notes/addresses-are-rooted-at-the-file-2026-12-19.md): a
// request to the file by it (`:M`, `:File:1`) goes out under the name the host knows, and its
// reply comes back from the `to` it named.
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const root = mkdtempSync(join(tmpdir(), 'opre-use-names-'));
cpSync(join(fixtures, 'app'), join(root, 'app'), { recursive: true });
const version = createHash('sha256').update('hi\n').digest('hex');

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe.each(['js', 'erlang', 'rust'])('a request to a `use` name of the file, on %s', (target) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target });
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
      .toEqual({ id: '2', re: ['hi\n', version], ty: ['Text', 'Text'], to: 'c', fr: ':File:1' });
  });
});
