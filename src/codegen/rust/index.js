export { codegenRust } from './program.js';
import { codegenRust } from './program.js';
import { mkdirSync, copyFileSync, existsSync, rmSync } from 'fs';
import { spawnSync, spawn as spawnChild } from 'child_process';
import { createInterface } from 'readline';
import { join } from 'path';
import { wireStringify, wireParse } from '../wire_json.js';
import { workspaceOf } from '../../build_root.js';

function resolveConstructorArgs(ctx, source, constructorArgs) {
  if (constructorArgs == null) return [];
  if (Array.isArray(constructorArgs)) return constructorArgs;
  const { ast } = ctx.extract(source);
  const fileActor = (ast.actors || []).find(a => !a.name);
  const order = (fileActor?.initParams || []).map(p => p.key || p.name);
  return order.map(n => constructorArgs[n]);
}

function argsForSpawn(args) {
  return args.length > 0 ? [JSON.stringify(args)] : [];
}

// One process per actor, kept alive as the Erlang harness keeps its VM. With
// BREVITY_READY set, the binary posts {"ev":"ready"} each time it goes back to
// reading input: when it's done with a message, or waiting on a reply. So a call
// waiting on a reply the test hasn't sent yet stays waiting, and its own reply
// can't come out until the test sends that one.
async function startLive(ctx, bin, args) {
  const child = spawnChild(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, BREVITY_READY: '1' } });
  ctx.children.add(child);
  const posts = [];
  let stderr = '';
  let exit = null;
  // Every line the binary reads follows one ready, so once there have been as many
  // readies as lines written, plus the one before the first, it's idle.
  let written = 0;
  let readies = 0;
  let waiter = null;
  const settle = (err) => {
    if (!waiter || (!err && readies <= written)) return;
    const w = waiter;
    waiter = null;
    clearTimeout(w.timer);
    if (err) w.reject(err); else w.resolve();
  };
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  child.stdin.on('error', () => { /* the close handler reports it */ });
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (!line.trim()) return;
    const msg = wireParse(line, { integers: 'number', check: true });
    if (msg && msg.ev === 'ready' && Object.keys(msg).length === 1) { readies++; settle(); }
    else posts.push(msg);
  });
  child.on('close', (code, signal) => {
    ctx.children.delete(child);
    exit = `Rust binary failed (exit ${code ?? signal}): ${stderr}`;
    settle(new Error(exit));
  });
  const idle = () => new Promise((resolve, reject) => {
    if (exit) { reject(new Error(exit)); return; }
    if (readies > written) { resolve(); return; }
    const timer = setTimeout(() => {
      waiter = null;
      reject(new Error(`Rust binary timed out waiting to read input. stderr: ${stderr}`));
    }, ctx.idleTimeoutMs);
    waiter = { resolve, reject, timer };
  });
  const write = (msg) => {
    written++;
    child.stdin.write(wireStringify(msg) + '\n');
  };
  await idle();
  return {
    send(msg) { write(msg); },
    // An actor that exits is gone: the send it exits on resolves, and a send to it
    // after that throws (as on every target).
    async sendAsync(msg) {
      if (exit) throw new Error(exit);
      write(msg);
      try { await idle(); } catch (err) { if (!exit) throw err; }
    },
    posts,
  };
}

export default {
  name: 'rust',
  codegen: codegenRust,
  runner: {
    async setup({ workerId, baseDir, extract, compile, spawnTimeoutMs }) {
      const cacheModule = await import(new URL('../../../__tests__/rust-cache.js', import.meta.url));
      const rustBase = join(baseDir, 'rust');
      // Its workspace, every checkout's (src/build_root.js); its manifest, this checkout's. A new
      // one starts as a clone of the first worker's, which holds the compiled dependencies (APFS
      // copy-on-write: nothing shared after).
      const rustDir = workspaceOf('rust', workerId);
      const first = workspaceOf('rust', 1);
      if (!existsSync(rustDir) && existsSync(first)) spawnSync('cp', ['-cR', first, rustDir]);
      const rustSrc = join(rustDir, 'src');
      mkdirSync(rustSrc, { recursive: true });
      copyFileSync(join(rustBase, 'Cargo.toml'), join(rustDir, 'Cargo.toml'));
      const binaryPath = join(rustDir, 'target', 'debug', 'brevity-actor');
      cacheModule.sweepRustCache();
      const children = new Set();
      // A live actor's wait for each message starts at the write, so a cargo build
      // never counts against it. It is a minute, as erlang's router waits for an event:
      // on a loaded machine (a full run) a reply can take far longer than it should,
      // and a real hang still fails, at the test's own timeout.
      // BREVITY_SPAWN_TIMEOUT_MS, set for a slow box, sets this one too.
      const idleTimeoutMs = process.env.BREVITY_SPAWN_TIMEOUT_MS ? spawnTimeoutMs : 60000;
      // The entries it built, for `discard`.
      const built = new Set();
      return {
        extract, compile, rustDir, rustSrc, binaryPath, spawnTimeoutMs, idleTimeoutMs, buildOrCached: cacheModule.buildOrCached, children, built,
        teardown() { for (const child of children) child.kill('SIGKILL'); },
        // Its workspace and each cache entry it built, removed (a test's own, made for it).
        discard() {
          for (const bin of built) for (const f of [bin, `${bin}.meta`]) rmSync(f, { force: true });
          rmSync(rustDir, { recursive: true, force: true });
        },
      };
    },

    async runActor(ctx, { source, compileOptions = {}, receive }) {
      const { ast } = ctx.extract(source, { remotes: compileOptions.remotes });
      const output = ctx.compile(ast, { ...compileOptions, target: 'rust' });
      const bin = ctx.buildOrCached({
        rustCode: output, rustDir: ctx.rustDir, rustSrc: ctx.rustSrc, buildBinaryPath: ctx.binaryPath, built: ctx.built,
      });
      const stdinData = receive.map(m => wireStringify(m)).join('\n') + '\n';
      const result = spawnSync(bin, [], { input: stdinData, encoding: 'utf-8', timeout: ctx.spawnTimeoutMs });
      if (result.status !== 0) throw new Error(`Rust binary failed (exit ${result.status}): ${result.stderr}`);
      return result.stdout.trim().split('\n').filter(Boolean).map(l => wireParse(l, { integers: 'number', check: true }));
    },

    async createActor(ctx, source, { compileOptions = {}, constructorArgs = null } = {}) {
      const { ast } = ctx.extract(source, { remotes: compileOptions.remotes });
      const output = ctx.compile(ast, { ...compileOptions, target: 'rust' });
      const bin = ctx.buildOrCached({
        rustCode: output, rustDir: ctx.rustDir, rustSrc: ctx.rustSrc, buildBinaryPath: ctx.binaryPath, built: ctx.built,
      });
      const args = argsForSpawn(resolveConstructorArgs(ctx, source, constructorArgs));
      return startLive(ctx, bin, args);
    },

    compileActor(ctx, source, { compileOptions = {}, constructorArgs = null } = {}) {
      const { ast } = ctx.extract(source, { remotes: compileOptions.remotes });
      const output = ctx.compile(ast, { ...compileOptions, target: 'rust' });
      const bin = ctx.buildOrCached({
        rustCode: output, rustDir: ctx.rustDir, rustSrc: ctx.rustSrc, buildBinaryPath: ctx.binaryPath, built: ctx.built,
      });
      const args = argsForSpawn(resolveConstructorArgs(ctx, source, constructorArgs));
      return {
        spawn() { return startLive(ctx, bin, args); },
      };
    },
  },
};
