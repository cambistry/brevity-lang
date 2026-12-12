import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// kanban/bv/system/git.mjs: git commands, one at a time in the order they arrive, against a
// temporary repository.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const repo = mkdtempSync(join(tmpdir(), 'kanban-git-'));
execFileSync('git', ['init', '-q', repo]);
const host = await start([appOf('git', { root })]);
const [app] = host.roots;
let n = 0;
const run = (dir, args) => host.send(app, { id: String(++n), op: [[{ dir, args }], 'run!'], ty: { dir: 'Text', args: ['%t', 'List', args.map(() => 'Text')] }, from: 'c' });
const TY = ['Integer', 'Text', 'Text'];

afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe('git', () => {
  it('replies a command\'s exit code and its output, raw', async () => {
    expect(await run(repo, ['rev-parse', '--is-inside-work-tree'])).toEqual({ id: String(n), re: [0n, 'true\n', ''], ty: TY, to: 'c' });
  });

  it('a failing command replies its code and its error', async () => {
    expect(await run(repo, ['cat-file', '-t', 'nope'])).toEqual({ id: String(n), re: [128n, '', 'fatal: Not a valid object name nope\n'], ty: TY, to: 'c' });
  });

  it('commands run one at a time, in the order they arrive', async () => {
    const id = (k) => String(n + k);
    const commit = run(repo, ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'a']);
    const count = run(repo, ['rev-list', '--count', 'HEAD']);
    expect(await commit).toEqual({ id: id(-1), re: [0n, '', ''], ty: TY, to: 'c' });
    expect(await count).toEqual({ id: id(0), re: [0n, '1\n', ''], ty: TY, to: 'c' });
  });

  it('a relative dir is read from the file that asks', async () => {
    expect(await run('.', ['rev-parse', '--show-prefix'])).toEqual({ id: String(n), re: [0n, 'kanban/bv/__tests__/fixtures/git/\n', ''], ty: TY, to: 'c' });
  });
});
