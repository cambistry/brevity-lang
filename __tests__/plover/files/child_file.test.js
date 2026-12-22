import { cpSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// A file actor made by its first message (one of the app's, `use M = "/model/m"`) whose cell is a
// File made as it starts, read only in a function: the File is made before the function runs.
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const root = mkdtempSync(join(tmpdir(), 'plover-child-file-'));
cpSync(join(fixtures, 'child'), join(root, 'child'), { recursive: true });

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe.each(['js', 'erlang', 'rust'])('a child file actor\'s File, read only in a function, on %s', (target) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('child', { root })], { target });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('is made before the function reads it', async () => {
    expect(await host.send(app, { id: '1', op: 'go', fr: 'c' }))
      .toEqual({ id: '1', re: 'hi\n', ty: 'Text', to: 'c' });
  });
});
