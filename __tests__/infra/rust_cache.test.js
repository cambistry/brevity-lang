import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, chmodSync, realpathSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createHash } from 'crypto';
import { buildOrCached, markOf, RUST_CACHE } from '../rust-cache.js';

// The rust build cache (__tests__/rust-cache.js): a binary is cached under its code's hash only
// when it carries that hash, and a workspace's lock left by a process that's gone is taken over.
// `cargo` is a stand-in on PATH: it builds the binary from the `main.rs` it finds, or, as when
// another process wrote its own `main.rs` meanwhile, from another code's.
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'rust-cache-')));
const rustDir = join(dir, 'ws');
const rustSrc = join(rustDir, 'src');
const buildBinaryPath = join(rustDir, 'target', 'debug', 'brevity-actor');
mkdirSync(rustSrc, { recursive: true });
mkdirSync(join(dir, 'bin'));
const cargo = join(dir, 'bin', 'cargo');
writeFileSync(cargo, `#!/bin/sh
mkdir -p target/debug
if [ -f "${dir}/other" ]; then cat "${dir}/other" > target/debug/brevity-actor; else cat src/main.rs > target/debug/brevity-actor; fi
`);
chmodSync(cargo, 0o755);
const path = process.env.PATH;
process.env.PATH = `${join(dir, 'bin')}:${path}`;
// Each run's code is its own, so no entry of another run's is met; each entry made is removed.
const run = Math.random().toString(36).slice(2);
const code = (name) => `// ${run} ${name}\nfn main() {}\n`;
const entry = (c) => join(RUST_CACHE, createHash('sha256').update(c).digest('hex').slice(0, 16));
const made = [];
afterAll(() => {
  process.env.PATH = path;
  for (const e of made) for (const f of [e, `${e}.meta`]) rmSync(f, { force: true });
  rmSync(dir, { recursive: true, force: true });
});

describe('a rust build cached', () => {
  it("is cached under its code's hash, the hash it carries", () => {
    const c = code('own');
    made.push(entry(c));
    const bin = buildOrCached({ rustCode: c, rustDir, rustSrc, buildBinaryPath });
    expect(bin).toBe(entry(c));
    expect(markOf(readFileSync(bin))).toBe(bin.slice(-16));
  });

  it("is refused, and never cached, when the binary is another code's", () => {
    const c = code('raced');
    made.push(entry(c));
    writeFileSync(join(dir, 'other'), 'bv-code-hash:0123456789abcdef');
    try {
      expect(() => buildOrCached({ rustCode: c, rustDir, rustSrc, buildBinaryPath })).toThrow(/left a binary of code 0123456789abcdef, not of/);
    } finally { rmSync(join(dir, 'other')); }
    expect(existsSync(entry(c))).toBe(false);
  });

  it("takes over a workspace's lock whose holder is gone", () => {
    const c = code('locked');
    made.push(entry(c));
    // A pid past any this machine gives.
    writeFileSync(join(rustDir, '.build.lock'), '99999999');
    expect(buildOrCached({ rustCode: c, rustDir, rustSrc, buildBinaryPath })).toBe(entry(c));
    expect(existsSync(join(rustDir, '.build.lock'))).toBe(false);
  });
});
