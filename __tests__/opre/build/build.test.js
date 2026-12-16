import { jest } from '@jest/globals';
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, buildPathOf, resolveActor } from '../../../opre/host.mjs';

// `opre build <actor>`: an app is the actor a path names, a file or a folder's `__main__.bv`,
// and its folder; its root builds to a hidden folder there, one folder per source file.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

describe('opre build', () => {
  it('builds the root to .opre-build/__main__.bv.build/build.mjs', async () => {
    rmSync(join(root, 'app', '.opre-build'), { recursive: true, force: true });
    const { out } = await build(appOf('app', { root }));
    expect(out).toBe(join(root, 'app', '.opre-build', '__main__.bv.build', 'build.mjs'));
    expect(existsSync(out)).toBe(true);
  });

  it('builds any actor by its path, in its folder', async () => {
    const app = appOf('lone/solo', { root });
    expect({ dir: app.dir, main: app.main }).toEqual({ dir: join(root, 'lone'), main: join(root, 'lone', 'solo.bv') });
    rmSync(join(root, 'lone', '.opre-build'), { recursive: true, force: true });
    const { out } = await build(app);
    expect(out).toBe(join(root, 'lone', '.opre-build', 'solo.bv.build', 'build.mjs'));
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
      "warning: '@add_child!' returns a Node that isn't its receiver, so a chain on it acts on the one it returns: return self, or give it a name that says it returns another (as 'new_child!' would) (__main__.bv:5)\n",
    ]);
  });

  it('a reused build reports the warnings its compile gave', async () => {
    rmSync(join(root, 'warns', '.opre-build'), { recursive: true, force: true });
    const written = [];
    const spy = jest.spyOn(process.stderr, 'write').mockImplementation((text) => { written.push(String(text)); return true; });
    try {
      await build(appOf('warns', { root }));
      const { compiled, warnings } = await build(appOf('warns', { root }));
      expect(compiled).toEqual([]);
      expect(warnings).toEqual([expect.objectContaining({ line: 5 })]);
    } finally { spy.mockRestore(); }
    expect(written).toHaveLength(2);
    expect(written[1]).toBe(written[0]);
  });
});

// A build is reused while what it was built from is unchanged: its source, the interfaces of
// the actors it uses, and the compiler. Each test builds a copy of `reuse` (a root that uses
// `./part`), so it can change one.
describe('opre build — reuse', () => {
  let dir;
  const fresh = () => {
    dir = mkdtempSync(join(tmpdir(), 'opre-reuse-'));
    cpSync(join(root, 'reuse'), dir, { recursive: true });
    rmSync(join(dir, '.opre-build'), { recursive: true, force: true });
    return appOf('.', { root: dir });
  };
  const edit = (name, from, to) => {
    const file = join(dir, name);
    writeFileSync(file, readFileSync(file, 'utf8').replace(from, to));
  };
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('a second build compiles nothing', async () => {
    const app = fresh();
    expect((await build(app)).compiled).toEqual([join(dir, 'part.bv'), join(dir, '__main__.bv')]);
    const again = await build(app);
    expect(again.compiled).toEqual([]);
    expect(again.out).toBe(buildPathOf(app, app.main));
    expect(again.deps).toEqual([{ path: './part', file: join(dir, 'part.bv'), out: buildPathOf(app, join(dir, 'part.bv')) }]);
  });

  it('a changed source rebuilds that file', async () => {
    const app = fresh();
    await build(app);
    edit('__main__.bv', 'v Integer = Part.double(n)', 'v Integer = Part.double(n + 1)');
    expect((await build(app)).compiled).toEqual([join(dir, '__main__.bv')]);
  });

  it("a used actor's changed body leaves its users' builds", async () => {
    const app = fresh();
    await build(app);
    edit('part.bv', 'n * 2', 'n + n');
    expect((await build(app)).compiled).toEqual([join(dir, 'part.bv')]);
  });

  it("a used actor's changed interface rebuilds its users", async () => {
    const app = fresh();
    await build(app);
    edit('part.bv', '@double = (n Integer) -> n * 2', '@double = (n Integer) -> n * 2\n\n@half = (n Integer) -> n / 2');
    expect((await build(app)).compiled).toEqual([join(dir, 'part.bv'), join(dir, '__main__.bv')]);
  });

  it('another compiler rebuilds every file', async () => {
    const app = fresh();
    await build(app);
    expect((await build(app, { compiler: 'another' })).compiled).toEqual([join(dir, 'part.bv'), join(dir, '__main__.bv')]);
  });

  it('a build that is gone is built again', async () => {
    const app = fresh();
    await build(app);
    rmSync(buildPathOf(app, app.main));
    expect((await build(app)).compiled).toEqual([join(dir, '__main__.bv')]);
  });
});

// A binary (erlang's beam here; rust's alike) is built again only when the code it was built
// from has changed: not for another compiler that generates the same code, and always after a
// build whose binary step stopped.
describe('opre build — reuse of a binary', () => {
  let dir;
  const fresh = () => {
    dir = mkdtempSync(join(tmpdir(), 'opre-reuse-'));
    cpSync(join(root, 'reuse'), dir, { recursive: true });
    rmSync(join(dir, '.opre-build'), { recursive: true, force: true });
    return appOf('.', { root: dir });
  };
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('another compiler that generates the same code builds no binary', async () => {
    const app = fresh();
    expect((await build(app, { target: 'erlang' })).built).toEqual([join(dir, 'part.bv'), join(dir, '__main__.bv')]);
    const again = await build(app, { target: 'erlang', compiler: 'another' });
    expect({ compiled: again.compiled, built: again.built }).toEqual({ compiled: [join(dir, 'part.bv'), join(dir, '__main__.bv')], built: [] });
  });

  it('a build whose binary step stopped builds that binary the next time', async () => {
    const app = fresh();
    await build(app, { target: 'erlang' });
    const file = join(dir, '__main__.bv');
    writeFileSync(file, readFileSync(file, 'utf8').replace('v Integer = Part.double(n)', 'v Integer = Part.double(n + 1)'));
    // Its beam can't be written: the build stops after its code is written, before its binary.
    const beam = join(dirname(buildPathOf(app, file, 'erlang')), 'build.beam');
    chmodSync(beam, 0o444);
    try {
      await expect(build(app, { target: 'erlang' })).rejects.toThrow('erlang compile failed');
    } finally { chmodSync(beam, 0o644); }
    const again = await build(app, { target: 'erlang' });
    expect({ compiled: again.compiled, built: again.built }).toEqual({ compiled: [], built: [file] });
  });
});

describe('opre build — errors', () => {
  it('a folder\'s actor is named by the folder, not its __main__', () => {
    expect(() => appOf('app/__main__.bv', { root })).toThrow("'app/__main__.bv' names a folder's actor by its file: name the folder, 'app'");
  });

  it('a folder run as an app has an actor of its own', () => {
    expect(() => appOf('no-root', { root })).toThrow("'no-root' has no actor: a __main__.bv");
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
      .toThrow("'./x' names no actor: no x.bv or x.mjs, and no folder x with a __main__");
  });
});

// Without its extension, a path names the one actor of that name: a file in a language
// opre loads, or a folder's `__main__`.
describe('opre build — a use path without its extension', () => {
  it('names the one file of that name', () => {
    expect(resolveActor('./solo', { from: join(root, 'lone'), appRoot: join(root, 'lone') })).toBe(join(root, 'lone', 'solo.bv'));
  });

  it("names a folder's __main__", () => {
    expect(resolveActor('/kit', { from: join(root, 'lone'), appRoot: join(root, 'lone') })).toBe(join(root, 'lone', 'kit', '__main__.bv'));
  });

  it("never names the __main__ itself: the folder is its name", () => {
    expect(() => resolveActor('./kit/__main__', { from: join(root, 'lone'), appRoot: join(root, 'lone') }))
      .toThrow("'./kit/__main__' names a folder's actor by its file: name the folder, './kit'");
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
