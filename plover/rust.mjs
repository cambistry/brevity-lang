// The rust target in plover: each `.bv` actor's build is a program, `build.rs`, built by cargo
// to a binary beside it, `build`, and each actor runs as a process of its own. An actor here
// has the face a js build's has (`create(binding)`, `receive(msg)`), so the host routes to it
// as to any other. Messages cross its stdin and stdout as JSON lines (src/codegen/wire_json.js).
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync } from 'fs';
import { spawn, spawnSync } from 'child_process';
import { createInterface } from 'readline';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { wireParse, wireStringify } from '../src/codegen/wire_json.js';

const RUST = join(dirname(fileURLToPath(import.meta.url)), '..', 'rust');

// Builds programs (`[rs, binary]` pairs) to their binaries, optimised, one after another in a
// cargo workspace of the app's (`dir`), on the repo's manifest and lockfile: its dependencies
// are built once, there. `built(pair)` follows each one built. A build that fails is thrown
// with cargo's messages, naming its file.
export function compileBinaries(pairs, dir, built) {
  if (!pairs.length) return;
  mkdirSync(join(dir, 'src'), { recursive: true });
  for (const name of ['Cargo.toml', 'Cargo.lock']) {
    const from = join(RUST, name);
    const to = join(dir, name);
    if (!existsSync(to) || readFileSync(to, 'utf8') !== readFileSync(from, 'utf8')) copyFileSync(from, to);
  }
  for (const pair of pairs) {
    const [rs, binary] = pair;
    copyFileSync(rs, join(dir, 'src', 'main.rs'));
    const r = spawnSync('cargo', ['build', '--release', '--quiet'], { cwd: dir, encoding: 'utf8', env: { ...process.env, RUSTFLAGS: '-A warnings' } });
    if (r.status !== 0) throw new Error(`rust build failed: ${rs}\n${r.stderr || r.error?.message}`);
    // Whole or not at all: written under another name and renamed into place.
    const partial = `${binary}.partial`;
    copyFileSync(join(dir, 'target', 'release', 'brevity-actor'), partial);
    chmodSync(partial, 0o755);
    renameSync(partial, binary);
    built(pair);
  }
}

// An actor run from its binary: its body runs as it starts, and `create` settles once it
// has, when it first waits for a message. What it posts goes to `binding.post`; what it writes
// to stderr is passed on.
export function rustActorOf(binary) {
  let child = null;
  return {
    // Its stdin ended: it reads the end and exits.
    // Settles once the process has exited.
    close() {
      if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
      const ended = new Promise((resolve) => child.once('exit', () => resolve()));
      child.stdin.end();
      return ended;
    },
    async create(binding) {
      child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, BREVITY_READY: '1' } });
      // The host runs while its actors do, as while erlang's VM does: one waiting on a reply
      // is still running. It ends at the host's `close`, or when the app ends it.
      child.stdin.on('error', () => { /* the exit reports it */ });
      // A process that ends before its body has run fails `create`: its body failed.
      let made;
      let failed;
      let isReady = false;
      const body = new Promise((resolve, reject) => { made = () => { isReady = true; resolve(); }; failed = reject; });
      createInterface({ input: child.stdout }).on('line', (line) => {
        if (!line.trim()) return;
        let msg;
        try { msg = wireParse(line); } catch { process.stderr.write(`${line}\n`); return; }
        if (msg && msg.ev === 'ready' && Object.keys(msg).length === 1) { made(); return; }
        binding.post(msg);
      });
      child.on('exit', (code, signal) => {
        const error = new Error(`${binary} exited (${code ?? signal})`);
        if (!isReady) { failed(error); return; }
        // One that fails once it's running (its body, waiting on a reply, then failing) is gone:
        // the host answers what it held.
        if (code !== 0) { binding.fault?.({ op: null, message: null, error }); binding.exited?.(error); }
      });
      const actor = { receive(msg) { child.stdin.write(`${wireStringify(msg)}\n`); } };
      binding.created?.(actor);
      await body;
      return actor;
    },
  };
}
