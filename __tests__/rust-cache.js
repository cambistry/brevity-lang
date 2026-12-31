// ── Rust Build Cache ────────────────────────────────────────────────────────
//
// Caches compiled Rust binaries to avoid redundant `cargo build` invocations.
//
// PROBLEM
// -------
// Each Rust test compiles Brevity source → Rust code → `cargo build` → binary.
// `cargo build` dominates runtime: ~5-30s per invocation, even incrementally.
// A full test suite with 50+ fixtures can take 20+ minutes on cold builds.
//
// SOLUTION
// --------
// Cache the compiled binary keyed by a SHA-256 digest of the generated Rust
// source code. On cache hit, skip `cargo build` entirely and run the cached
// binary directly. Warm runs drop from minutes to sub-second.
//
// CACHE LAYOUT
// ------------
// In the main checkout's `.cache/` (src/build_root.js), every worktree's:
//   rust/cache/<hash>       — compiled binary (statically linked, runs from anywhere)
//   rust/cache/<hash>.meta  — JSON provenance: { testFile, createdAt }; its mtime the entry's
//                             last use, renewed on every hit (`buildOrCached`'s, wire's `fetchKept`)
//
// wire keeps the binaries it builds here too, as their entries are (wire/kept_builds.mjs), and
// this sweep sweeps them.
//
// The hash is the first 16 hex chars of SHA-256(generated_rust_code). This
// means any change to the Brevity source, parser, or codegen that alters the
// generated Rust output automatically invalidates the cache — no manual
// version tracking needed.
//
// PROVENANCE & INVALIDATION
// -------------------------
// Each cache entry records which test file produced it (via `testFile`) and
// when it was created (via `createdAt` as epoch ms), and its last use (its .meta's mtime).
//
// On module load, `sweepRustCache()` iterates all .meta files and deletes
// entries that are stale:
//
//   1. Unused for RUST_CACHE_DAYS (7, or BREVITY_RUST_CACHE_DAYS) → delete, whatever made it
//   2. Test file deleted → cache entry is orphaned → delete
//   3. Test file modified after cache creation → test may have changed
//      its source strings → old binary is suspect → delete
//   4. Corrupt or unreadable .meta → delete
//   5. No testFile recorded (null) → kept until it ages out (1)
//
// A compiler change gives every fixture it moves a new key: the old entries match nothing,
// are used no more, and go once they've been unused for the age.
//
// CONCURRENCY
// -----------
// Jest runs test files in parallel across workers. Each worker has its own
// `cargo build` workspace (`.cache/rust/w1/`, `w2/`, ..., src/build_root.js) but shares
// the cache directory. This is safe because:
//
//   - Different test sources produce different hashes → no write contention
//   - Same hash from two workers is idempotent → both produce the same binary
//   - The sweep runs at module load time in each worker, but is idempotent
//   - Worst case on a race: a cache miss that triggers one extra cargo build
//
// The cached binaries are statically linked Rust executables. They don't
// depend on the worker directory — they read stdin, write stdout. No need
// to copy them into worker folders.
//
// USAGE
// -----
//   import { buildOrCached, sweepRustCache } from './rust-cache.js';
//
//   // At module load time (once per worker):
//   sweepRustCache();
//
//   // Per test invocation:
//   const binaryPath = buildOrCached({ rustCode, rustDir, binaryPath });
//   // → returns path to a ready-to-run binary (cached or freshly built)

import { writeFileSync, readFileSync, mkdirSync, copyFileSync, readdirSync, unlinkSync, existsSync, statSync, chmodSync, renameSync, utimesSync, openSync, closeSync, writeSync } from 'fs';
import { createHash } from 'crypto';
import { execSync } from 'child_process';
import { availableParallelism } from 'os';

// Every jest worker may build at once, and cargo takes every core by default: on a full
// run (js, erlang, rust, dom) that saturates the machine and times out live tests. A
// build gets a share of the cores. BREVITY_CARGO_JOBS overrides it.
const CARGO_JOBS = Number(process.env.BREVITY_CARGO_JOBS) || Math.max(1, Math.floor(availableParallelism() / 4));
import { join } from 'path';
import { RUST_CACHE } from '../src/build_root.js';

/** Directory where cached binaries and their .meta files live: every checkout's (src/build_root.js). */
export { RUST_CACHE };
mkdirSync(RUST_CACHE, { recursive: true });

// How long an entry unused is kept, in days.
export const RUST_CACHE_DAYS = Number(process.env.BREVITY_RUST_CACHE_DAYS) || 7;
const DAY = 24 * 60 * 60 * 1000;

// ── Sweep ───────────────────────────────────────────────────────────────────

/**
 * Delete stale cache entries on startup.
 *
 * "Stale" means:
 *   - Unused for RUST_CACHE_DAYS: its .meta not renewed by a hit since
 *   - The originating test file no longer exists (orphaned entry)
 *   - The originating test file was modified after the cache was created
 *     (test source may have changed → binary is suspect)
 *   - The .meta file is corrupt or unreadable
 *
 * Entries with testFile: null have no provenance to check: they go once unused for the age.
 */
export function sweepRustCache(cache = RUST_CACHE) {
  let files;
  try { files = readdirSync(cache); } catch { return; }

  for (const file of files) {
    if (!file.endsWith('.meta')) continue;

    const metaPath = join(cache, file);
    const binaryPath = join(cache, file.slice(0, -5)); // strip ".meta"

    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf-8'));
      const unused = Date.now() - statSync(metaPath).mtimeMs > RUST_CACHE_DAYS * DAY;
      const gone = !unused && meta.testFile && !existsSync(meta.testFile);
      const newer = !unused && meta.testFile && !gone && statSync(meta.testFile).mtimeMs > meta.createdAt;

      if (unused || gone || newer) {
        unlinkSync(metaPath);
        if (existsSync(binaryPath)) unlinkSync(binaryPath);
      }
    } catch {
      // Corrupt meta — clean up both files
      try { unlinkSync(metaPath); } catch { /* ignore */ }
      try { if (existsSync(binaryPath)) unlinkSync(binaryPath); } catch { /* ignore */ }
    }
  }
}

// An entry's last use, its .meta's mtime, renewed on a hit. One that has none is left as it is.
export function renewRustEntry(entry) {
  const now = new Date();
  try { utimesSync(`${entry}.meta`, now, now); } catch { /* no .meta */ }
}

// ── Provenance detection ────────────────────────────────────────────────────

/**
 * Walk the call stack to find the .test.js file that triggered this build.
 *
 * Tries two strategies:
 *   1. Parse the Error stack trace for file:// URLs (ESM) or paren-wrapped
 *      paths (CJS) ending in .test.js
 *   2. Fall back to Jest's expect.getState().testPath global
 *
 * Returns an absolute path, or null if detection fails.
 */
function getCallerTestFile() {
  const stack = new Error().stack;
  for (const line of stack.split('\n')) {
    const m = line.match(/file:\/\/(\/[^\s:)]+\.test\.js)/)
           || line.match(/\((\/[^\s:)]+\.test\.js)/);
    if (m) return m[1];
  }
  try { return expect.getState().testPath; } catch { /* ignore */ }
  return null;
}

// ── A binary's code ─────────────────────────────────────────────────────────

// A binary carries the hash of the code it was built from, a static the linker keeps (`#[used]`):
// `bv-code-hash:<hash>` in its bytes. An entry is checked against its name by it.
const MARK = 'bv-code-hash:';
const codeMark = (hash) => `\n// The hash of the code this binary is built from (__tests__/rust-cache.js).\n#[used]\nstatic BV_CODE_HASH: [u8; ${MARK.length + 16}] = *b"${MARK}${hash}";\n`;
/** The hash a binary's bytes carry, or null. */
export function markOf(bytes) {
  const at = bytes.indexOf(MARK);
  if (at < 0) return null;
  const hash = bytes.subarray(at + MARK.length, at + MARK.length + 16).toString('latin1');
  return /^[0-9a-f]{16}$/.test(hash) ? hash : null;
}

// ── A workspace's lock ──────────────────────────────────────────────────────

// One build in a workspace at a time: a second process writing its `main.rs` while the first
// builds gives the first the second's binary, cached under the first's code. Held from the write
// to the copy; one whose holder is gone (its pid, or none written for 10s) is taken over.
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function withWorkspace(rustDir, build) {
  const lock = join(rustDir, '.build.lock');
  for (;;) {
    try {
      const fd = openSync(lock, 'wx');
      writeSync(fd, String(process.pid));
      closeSync(fd);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let gone;
      try {
        const holder = Number(readFileSync(lock, 'utf8') || 0);
        // An empty one is a holder between its create and its write, or one that died there.
        gone = holder ? !alive(holder) : Date.now() - statSync(lock).mtimeMs > 10000;
      } catch (err) {
        if (err.code === 'ENOENT') continue; // released as it was read
        throw err;
      }
      if (gone) { try { unlinkSync(lock); } catch { /* another took it over */ } continue; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
    }
  }
  try { return build(); } finally { try { unlinkSync(lock); } catch { /* ignore */ } }
}

// ── Build or retrieve from cache ────────────────────────────────────────────

/**
 * Return a path to a compiled Rust binary for the given generated code.
 *
 * On cache miss:
 *   1. Write rustCode to <rustDir>/src/main.rs
 *   2. Run `cargo build --quiet` in rustDir
 *   3. Copy the compiled binary from buildBinaryPath to rust/cache/<hash>
 *   4. Write a .meta file recording provenance
 *
 * On cache hit:
 *   Skip all of the above; renew its last use (its .meta's mtime) and return the cached
 *   binary path directly.
 *
 * @param {string} rustCode     — generated Rust source (main.rs content)
 * @param {string} rustDir      — worker-specific cargo workspace (rust/w1/)
 * @param {string} rustSrc      — source dir within workspace (rust/w1/src/)
 * @param {string} buildBinaryPath — where cargo puts the binary (rust/w1/target/debug/brevity-actor)
 * @param {Set<string>} [built]  — each entry this call builds is added to it
 * @returns {string} — absolute path to a ready-to-run binary
 */
export function buildOrCached({ rustCode, rustDir, rustSrc, buildBinaryPath, built }) {
  const hash = createHash('sha256').update(rustCode).digest('hex').slice(0, 16);
  const cachedBinary = join(RUST_CACHE, hash);
  const cachedMeta = join(RUST_CACHE, `${hash}.meta`);

  if (existsSync(cachedBinary)) renewRustEntry(cachedBinary);
  else withWorkspace(rustDir, () => {
    // Another process may have built it while this one waited.
    if (existsSync(cachedBinary)) return;
    // Cache miss — full cargo build, the binary marked with its code's hash.
    writeFileSync(join(rustSrc, 'main.rs'), rustCode + codeMark(hash));
    // The environment as this module sees it (a test's own, under jest), not the process's.
    execSync(`cargo build --quiet --jobs ${CARGO_JOBS}`, { cwd: rustDir, stdio: 'pipe', env: process.env });
    // A binary that isn't this code's (another's, built from its `main.rs`) is never cached.
    const mark = markOf(readFileSync(buildBinaryPath));
    if (mark !== hash) throw new Error(`internal: cargo in ${rustDir} left a binary of ${mark ? `code ${mark}` : 'unmarked code'}, not of ${hash}`);
    // Whole or not at all: another worker building the same code reads the entry as soon as
    // it exists, so it's written under another name and renamed into place.
    const partial = `${cachedBinary}.${process.pid}.${process.env.JEST_WORKER_ID ?? 0}.partial`;
    copyFileSync(buildBinaryPath, partial);
    chmodSync(partial, 0o755);
    renameSync(partial, cachedBinary);

    const testFile = getCallerTestFile();
    writeFileSync(cachedMeta, JSON.stringify({ testFile, createdAt: Date.now() }));
    built?.add(cachedBinary);
  });

  return cachedBinary;
}
