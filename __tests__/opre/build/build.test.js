import { existsSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build } from '../../../opre/host.mjs';

// `opre build <app>`: an app is a folder; its root actor, `main.bv`, builds to a hidden
// folder beside it, one folder per source file.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

describe('opre build', () => {
  it('builds the root to .opre-build/main.bv.build/build.mjs', async () => {
    rmSync(join(root, 'app', '.opre-build'), { recursive: true, force: true });
    const { out } = await build(appOf('app', { root }));
    expect(out).toBe(join(root, 'app', '.opre-build', 'main.bv.build', 'build.mjs'));
    expect(existsSync(out)).toBe(true);
  });
});

describe('opre build — errors', () => {
  it('an app is named by its folder, not its root file', () => {
    expect(() => appOf('app/main.bv', { root })).toThrow("'app/main.bv' is not an app: an app is a folder: name its folder, 'app'");
  });

  it('an app has a root actor', () => {
    expect(() => appOf('no-root', { root })).toThrow("'no-root' has no root actor: a main.bv");
  });

  it('a use path names one actor', async () => {
    await expect(build(appOf('two-actors', { root }))).rejects.toThrow("'./twin' names 2 actors: twin.bv, twin.mjs");
  });
});
