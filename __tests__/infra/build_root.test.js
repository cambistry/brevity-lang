import { mkdtempSync, mkdirSync, copyFileSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

// Where builds are kept (src/build_root.js), on a repo of its own: its main checkout, a worktree
// made by a plain `git worktree add`, and a copy of the code outside any checkout.
const here = dirname(fileURLToPath(import.meta.url));
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'build-root-')));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, stdio: 'pipe' });
const withModule = (root) => {
  mkdirSync(join(root, 'src'), { recursive: true });
  copyFileSync(join(here, '..', '..', 'src', 'build_root.js'), join(root, 'src', 'build_root.js'));
  writeFileSync(join(root, 'package.json'), '{ "type": "module" }');
};
const main = join(dir, 'main');
withModule(main);
git(main, 'init', '-q');
git(main, 'add', 'src', 'package.json');
git(main, 'commit', '-q', '-m', 'x');
const worktree = join(main, '.worktrees', 'a');
git(main, 'worktree', 'add', '-q', '--detach', worktree);
const copy = join(dir, 'copy');
withModule(copy);
const rootOf = (checkout) => import(pathToFileURL(join(checkout, 'src', 'build_root.js')).href);

describe('the build root', () => {
  it("is the main checkout's .cache, from the main checkout and from a worktree", async () => {
    expect((await rootOf(main)).BUILD_ROOT).toBe(join(main, '.cache'));
    expect((await rootOf(worktree)).BUILD_ROOT).toBe(join(main, '.cache'));
    expect((await rootOf(worktree)).RUST_CACHE).toBe(join(main, '.cache', 'rust', 'cache'));
  });

  it("gives a jest worker one workspace for every checkout, and another runner its checkout's", async () => {
    const [m, w] = [await rootOf(main), await rootOf(worktree)];
    expect(w.workspaceOf('rust', 3)).toBe(join(main, '.cache', 'rust', 'w3'));
    expect(w.workspaceOf('erlang', 3)).toBe(m.workspaceOf('erlang', 3));
    expect(w.workspaceOf('rust', 'probe')).not.toBe(m.workspaceOf('rust', 'probe'));
    expect(dirname(w.workspaceOf('rust', 'probe'))).toBe(join(main, '.cache', 'rust'));
  });

  it("is a copy's own .cache, outside any checkout", async () => {
    expect((await rootOf(copy)).BUILD_ROOT).toBe(join(copy, '.cache'));
  });
});
