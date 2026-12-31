import { jest } from '@jest/globals';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, buildPathOf, resolveActor } from '../../../wire/host.mjs';
import { toolchainOf } from '../../../wire/kept_builds.mjs';
import { RUST_CACHE_DAYS, sweepRustCache } from '../../rust-cache.js';

// `wire build <actor>`: an app is the actor a path names, a file or a folder's `__main__.bv`,
// and its folder; its root builds to a hidden folder there, one folder per source file.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('wire build', () => {
  it('builds the root to .wire-build/__main__.bv.build/build.mjs', async () => {
    rmSync(join(root, 'app', '.wire-build'), { recursive: true, force: true });
    const { out } = await build(appOf('app', { root }));
    expect(out).toBe(join(root, 'app', '.wire-build', '__main__.bv.build', 'build.mjs'));
    expect(existsSync(out)).toBe(true);
  });

  it('builds any actor by its path, in its folder', async () => {
    const app = appOf('lone/solo', { root });
    expect({ dir: app.dir, main: app.main }).toEqual({ dir: join(root, 'lone'), main: join(root, 'lone', 'solo.bv') });
    rmSync(join(root, 'lone', '.wire-build'), { recursive: true, force: true });
    const { out } = await build(app);
    expect(out).toBe(join(root, 'lone', '.wire-build', 'solo.bv.build', 'build.mjs'));
  });
});

describe('wire build — warnings', () => {
  it('builds, and writes each warning to stderr with its file and line', async () => {
    rmSync(join(root, 'warns', '.wire-build'), { recursive: true, force: true });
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
    rmSync(join(root, 'warns', '.wire-build'), { recursive: true, force: true });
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
describe('wire build — reuse', () => {
  let dir;
  const fresh = () => {
    dir = mkdtempSync(join(tmpdir(), 'wire-reuse-'));
    cpSync(join(root, 'reuse'), dir, { recursive: true });
    rmSync(join(dir, '.wire-build'), { recursive: true, force: true });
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

// A binary (erlang's beam here; rust's alike) is built again only when what it's built from has
// changed: its code, its target, its toolchain. Not for another compiler that generates the same
// code, nor in another root (another worktree) whose code is the same: it's kept, shared
// (wire/kept_builds.mjs). Always after a build whose binary step stopped.
describe('wire build — reuse of a binary', () => {
  let dir, kept;
  const fresh = () => {
    dir = mkdtempSync(join(tmpdir(), 'wire-reuse-'));
    cpSync(join(root, 'reuse'), join(dir, 'app'), { recursive: true });
    rmSync(join(dir, 'app', '.wire-build'), { recursive: true, force: true });
    kept = join(dir, 'checkout', '.cache', 'rust', 'cache');
    return appOf('.', { root: join(dir, 'app') });
  };
  // Another root of the same app, as another worktree's: its own builds, the same kept binaries.
  const another = () => {
    cpSync(join(root, 'reuse'), join(dir, 'other'), { recursive: true });
    rmSync(join(dir, 'other', '.wire-build'), { recursive: true, force: true });
    return appOf('.', { root: join(dir, 'other') });
  };
  const files = (app, ...names) => names.map((n) => join(app.dir, n));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('another compiler that generates the same code builds no binary', async () => {
    const app = fresh();
    expect((await build(app, { target: 'erlang', kept })).built).toEqual(files(app, 'part.bv', '__main__.bv'));
    const again = await build(app, { target: 'erlang', kept, compiler: 'another' });
    expect({ compiled: again.compiled, built: again.built }).toEqual({ compiled: files(app, 'part.bv', '__main__.bv'), built: [] });
  });

  it('another root with the same code builds no binary: the kept one is put in place', async () => {
    await build(fresh(), { target: 'erlang', kept });
    const other = another();
    const again = await build(other, { target: 'erlang', kept });
    expect({ compiled: again.compiled, built: again.built }).toEqual({ compiled: files(other, 'part.bv', '__main__.bv'), built: [] });
    expect(existsSync(join(dirname(buildPathOf(other, join(other.dir, '__main__.bv'), 'erlang')), 'build.beam'))).toBe(true);
  });

  // A binary new to the system is scanned as it first runs (macOS): a kept one is put in place
  // as the file already there, so each root's is the kept entry's one file.
  it('the kept binary put in place is the kept file, one for every root', async () => {
    const app = fresh();
    await build(app, { target: 'erlang', kept });
    const other = another();
    await build(other, { target: 'erlang', kept });
    const beam = (a) => statSync(join(dirname(buildPathOf(a, join(a.dir, '__main__.bv'), 'erlang')), 'build.beam'));
    expect(beam(other).ino).toBe(beam(app).ino);
  });

  // That one file is never written into: a root's binary built again is a new file, renamed over
  // its link, so the kept entry and every other root's binary keep the code they were built from.
  it("a root built again from new code leaves the kept binary and another root's as they were", async () => {
    const app = fresh();
    await build(app, { target: 'erlang', kept });
    const other = another();
    await build(other, { target: 'erlang', kept });
    const beamOf = (a) => join(dirname(buildPathOf(a, join(a.dir, '__main__.bv'), 'erlang')), 'build.beam');
    const before = readFileSync(beamOf(app));
    const keptBefore = readdirSync(kept).filter((f) => !f.endsWith('.meta')).map((f) => [f, readFileSync(join(kept, f))]);
    const main = join(other.dir, '__main__.bv');
    writeFileSync(main, `${readFileSync(main, 'utf8')}\n@extra = { return 1 }\n`);
    expect((await build(other, { target: 'erlang', kept })).built).toEqual([main]);
    expect(readFileSync(beamOf(other)).equals(before)).toBe(false);
    expect(readFileSync(beamOf(app)).equals(before)).toBe(true);
    expect(keptBefore.filter(([f, b]) => !readFileSync(join(kept, f)).equals(b)).map(([f]) => f)).toEqual([]);
  });

  it('another toolchain builds every binary whose code is unchanged', async () => {
    const app = fresh();
    await build(app, { target: 'erlang', kept });
    const again = await build(app, { target: 'erlang', kept, toolchain: 'another' });
    expect({ compiled: again.compiled, built: again.built }).toEqual({ compiled: [], built: files(app, 'part.bv', '__main__.bv') });
  });

  it("rust's toolchain is its manifest and lockfile too", () => {
    const crate = mkdtempSync(join(tmpdir(), 'wire-crate-'));
    try {
      for (const f of ['Cargo.toml', 'Cargo.lock']) cpSync(join(repo, 'rust', f), join(crate, f));
      expect(toolchainOf('rust', crate)).toBe(toolchainOf('rust'));
      const edited = mkdtempSync(join(tmpdir(), 'wire-crate-'));
      cpSync(crate, edited, { recursive: true });
      writeFileSync(join(edited, 'Cargo.toml'), `${readFileSync(join(edited, 'Cargo.toml'), 'utf8')}\n# another manifest\n`);
      expect(toolchainOf('rust', edited)).not.toBe(toolchainOf('rust'));
      rmSync(edited, { recursive: true, force: true });
    } finally { rmSync(crate, { recursive: true, force: true }); }
  });

  it('a build whose binary step stopped builds that binary the next time', async () => {
    const app = fresh();
    await build(app, { target: 'erlang', kept });
    const [file] = files(app, '__main__.bv');
    writeFileSync(file, readFileSync(file, 'utf8').replace('v Integer = Part.double(n)', 'v Integer = Part.double(n + 1)'));
    // Its beam can't be written (a folder where it's written, beside it): the build stops after
    // its code is written, before its binary.
    const partial = join(dirname(buildPathOf(app, file, 'erlang')), 'build.beam.partial');
    mkdirSync(partial);
    try {
      await expect(build(app, { target: 'erlang', kept })).rejects.toThrow('erlang compile failed');
    } finally { rmSync(partial, { recursive: true, force: true }); }
    const again = await build(app, { target: 'erlang', kept });
    expect({ compiled: again.compiled, built: again.built }).toEqual({ compiled: [], built: [file] });
  });

  // A kept binary's provenance is the test that built it, in the checkout it's kept in (here
  // `checkout`, standing for the main one): the rust tests' sweep removes it once that test
  // changes after it, or is gone.
  it('the sweep removes a kept binary once the test that built it has changed', async () => {
    await build(fresh(), { target: 'erlang', kept });
    const metas = readdirSync(kept).filter((f) => f.endsWith('.meta'));
    expect(metas).toHaveLength(2);
    const test = join(realpathSync(dir), 'checkout', relative(repo, fileURLToPath(import.meta.url)));
    expect(metas.map((m) => JSON.parse(readFileSync(join(kept, m), 'utf8')).testFile)).toEqual([test, test]);
    mkdirSync(dirname(test), { recursive: true });
    writeFileSync(test, '');
    const past = new Date(Date.now() - 60000);
    utimesSync(test, past, past);
    sweepRustCache(kept);
    expect(readdirSync(kept)).toHaveLength(4);
    writeFileSync(test, 'changed');
    sweepRustCache(kept);
    expect(readdirSync(kept)).toEqual([]);
  });

  // An entry's last use is its .meta's mtime: the sweep removes one unused for RUST_CACHE_DAYS,
  // whatever made it, and a hit (a kept binary put in place) renews it.
  it('the sweep removes a kept binary unused for its age, and keeps one used within it', async () => {
    const app = fresh();
    await build(app, { target: 'erlang', kept });
    const test = join(realpathSync(dir), 'checkout', relative(repo, fileURLToPath(import.meta.url)));
    mkdirSync(dirname(test), { recursive: true });
    writeFileSync(test, '');
    const past = new Date(Date.now() - 60000);
    utimesSync(test, past, past);
    const metas = readdirSync(kept).filter((f) => f.endsWith('.meta')).map((m) => join(kept, m));
    const daysAgo = (d) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);
    utimesSync(metas[0], daysAgo(RUST_CACHE_DAYS - 1), daysAgo(RUST_CACHE_DAYS - 1));
    utimesSync(metas[1], daysAgo(RUST_CACHE_DAYS + 1), daysAgo(RUST_CACHE_DAYS + 1));
    sweepRustCache(kept);
    expect(readdirSync(kept).sort()).toEqual([metas[0].slice(kept.length + 1, -5), metas[0].slice(kept.length + 1)].sort());
  });

  it('a hit renews a kept binary\'s last use', async () => {
    await build(fresh(), { target: 'erlang', kept });
    const test = join(realpathSync(dir), 'checkout', relative(repo, fileURLToPath(import.meta.url)));
    mkdirSync(dirname(test), { recursive: true });
    writeFileSync(test, '');
    const past = new Date(Date.now() - 60000);
    utimesSync(test, past, past);
    const old = new Date(Date.now() - (RUST_CACHE_DAYS + 1) * 24 * 60 * 60 * 1000);
    for (const m of readdirSync(kept).filter((f) => f.endsWith('.meta'))) utimesSync(join(kept, m), old, old);
    await build(another(), { target: 'erlang', kept });
    sweepRustCache(kept);
    expect(readdirSync(kept)).toHaveLength(4);
  });
});

describe('wire build — errors', () => {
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
// wire loads, or a folder's `__main__`.
describe('wire build — a use path without its extension', () => {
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
describe('wire build — a use path with its extension', () => {
  it('names that file, beside another language\'s', async () => {
    rmSync(join(root, 'exact', '.wire-build'), { recursive: true, force: true });
    const { deps } = await build(appOf('exact', { root }));
    expect(deps).toEqual([{ path: './twin.mjs', file: join(root, 'exact', 'twin.mjs') }]);
    expect(resolveActor('./twin.bv', { from: join(root, 'exact'), appRoot: join(root, 'exact') })).toBe(join(root, 'exact', 'twin.bv'));
    expect(resolveActor('/twin.mjs', { from: join(root, 'exact'), appRoot: join(root, 'exact') })).toBe(join(root, 'exact', 'twin.mjs'));
  });
});
