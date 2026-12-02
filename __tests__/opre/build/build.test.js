import { jest } from '@jest/globals';
import { existsSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, resolveActor } from '../../../opre/host.mjs';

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

describe('opre build — warnings', () => {
  it('builds, and writes each warning to stderr with its file and line', async () => {
    rmSync(join(root, 'warns', '.opre-build'), { recursive: true, force: true });
    const written = [];
    const spy = jest.spyOn(process.stderr, 'write').mockImplementation((text) => { written.push(String(text)); return true; });
    try {
      const { out, warnings } = await build(appOf('warns', { root }));
      expect(existsSync(out)).toBe(true);
      expect(warnings).toEqual([expect.objectContaining({ line: 5 })]);
    } finally { spy.mockRestore(); }
    expect(written).toEqual([
      "warning: '@add_child!' returns a Node that isn't its receiver, so a chain on it acts on the one it returns: return self, or give it a name that says it returns another (as 'new_child!' would) (main.bv:5)\n",
    ]);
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

  it('a use path with an extension names a file that is there', () => {
    expect(() => resolveActor('./gone.mjs', { from: join(root, 'exact'), appRoot: join(root, 'exact') }))
      .toThrow("'./gone.mjs' names no actor: no gone.mjs");
  });

  it('a use path without one names a file or a folder that is there', () => {
    expect(() => resolveActor('./x', { from: join(root, 'lone'), appRoot: join(root, 'lone') }))
      .toThrow("'./x' names no actor: no x.bv or x.mjs, and no folder x with a main");
  });
});

// Without its extension, a path names the one actor of that name: a file in a language
// opre loads, or a folder's main.
describe('opre build — a use path without its extension', () => {
  it('names the one file of that name', () => {
    expect(resolveActor('./solo', { from: join(root, 'lone'), appRoot: join(root, 'lone') })).toBe(join(root, 'lone', 'solo.bv'));
  });

  it("names a folder's main", () => {
    expect(resolveActor('/kit', { from: join(root, 'lone'), appRoot: join(root, 'lone') })).toBe(join(root, 'lone', 'kit', 'main.bv'));
  });
});

// With its extension, a path names that file exactly, so actors of one name in several
// languages sit side by side.
describe('opre build — a use path with its extension', () => {
  it('names that file, beside another language\'s', async () => {
    rmSync(join(root, 'exact', '.opre-build'), { recursive: true, force: true });
    const { deps } = await build(appOf('exact', { root }));
    expect(deps).toEqual([{ path: './twin.mjs', file: join(root, 'exact', 'twin.mjs') }]);
    expect(resolveActor('./twin.bv', { from: join(root, 'exact'), appRoot: join(root, 'exact') })).toBe(join(root, 'exact', 'twin.bv'));
    expect(resolveActor('/twin.mjs', { from: join(root, 'exact'), appRoot: join(root, 'exact') })).toBe(join(root, 'exact', 'twin.mjs'));
  });
});
