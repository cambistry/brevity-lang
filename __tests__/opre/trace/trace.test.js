import { cpSync, mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// The host's `trace`, for measuring (kanban/profile-bv.mjs): it hears each message as it's
// routed, from the file that sent it, and each file File reads from disk. The File fixtures
// are copied to a fresh folder, as their own test does.
const fixtures = join(dirname(fileURLToPath(import.meta.url)), '..', 'files', 'fixtures');
const root = mkdtempSync(join(tmpdir(), 'opre-trace-'));
cpSync(fixtures, root, { recursive: true });
const configPath = join(root, 'app', 'config.json');
const messages = [];
const reads = [];
const host = await start([appOf('app', { root })], {
  trace: { message: (from, msg) => messages.push({ from, msg }), read: (path) => reads.push(path) },
});
const [app] = host.roots;

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('opre trace', () => {
  it('hears a read through File: the app\'s message to it, File\'s reply, and the file read', async () => {
    writeFileSync(configPath, '{"a":1}');
    messages.length = 0;
    reads.length = 0;
    expect(await host.send(app, { id: '1', op: 'text', from: 'c' })).toEqual({ id: '1', re: ['{"a":1}'], ty: ['Text'], to: 'c' });
    expect(messages.map(({ from, msg }) => [from === app ? 'app' : from, msg.re !== undefined ? 'reply' : [msg.op].flat().pop()])).toEqual([
      ['app', '$as'],
      ['File', 'reply'],
      ['app', 'reply'],
    ]);
    expect(reads).toEqual([configPath]);
  });
});
