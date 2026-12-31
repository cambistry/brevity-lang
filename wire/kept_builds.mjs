// The binaries wire builds (erlang's `.beam`, rust's executable), kept in the rust tests' cache
// and swept with them (`sweepRustCache`, __tests__/rust-cache.js): every checkout's
// (src/build_root.js), each entry named by what it's built from. That is its key: its generated
// code, its target and the target's toolchain (rust: `rustc -vV`, the crate's manifest and lockfile;
// erlang: the OTP release and its compiler). A binary beside its build records the key it was
// built from, `<binary>.from`, written once it's built or fetched: it's current while that key
// is its code's.
import { createHash } from 'crypto';
import { spawnSync } from 'child_process';
import { chmodSync, constants, copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from 'fs';
import { join, relative, resolve, sep } from 'path';
import { CHECKOUT, RUST_CACHE } from '../src/build_root.js';

export const KEPT = RUST_CACHE;

const hash = (...parts) => {
  const h = createHash('sha256');
  for (const p of parts) h.update(p).update('\0');
  return h.digest('hex');
};

// What, besides its code, a target's binary is built from. Asked once a process.
const toolchains = {};
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${r.stderr || r.error?.message}`);
  return r.stdout;
};
// `crate`: the folder of rust's manifest and lockfile (the repo's, or a test's stand-in).
export function toolchainOf(target, crate = join(CHECKOUT, 'rust')) {
  if (target === 'rust') {
    return (toolchains[crate] ??= hash('release', run('rustc', ['-vV']),
      readFileSync(join(crate, 'Cargo.toml')), readFileSync(join(crate, 'Cargo.lock'))));
  }
  if (target === 'erlang') {
    return (toolchains.erlang ??= hash(run('erl', ['-noshell', '-eval',
      'io:put_chars([erlang:system_info(otp_release), " ", code:lib_dir(compiler)]), halt().'])));
  }
  throw new Error(`'${target}' builds no binary`);
}

// A binary's key: its code (the file it's built from), its target, its toolchain.
export const keyOf = (source, target, toolchain) => hash(target, toolchain, readFileSync(source)).slice(0, 16);

const recordOf = (binary) => `${binary}.from`;
export const isBuilt = (binary, key) => existsSync(binary) && existsSync(recordOf(binary)) && readFileSync(recordOf(binary), 'utf8') === key;

// Whole or not at all: each copy is written under another name and renamed into place. A link
// where it can be: a binary new to the system is scanned as it first runs (on macOS, ~120 ms;
// seconds under load), and a link is the file already run, its kept entry and every build's
// one file. Nothing writes into a binary in place: a build renames a new one over it.
function place(from, to) {
  const partial = `${to}.${process.pid}.partial`;
  rmSync(partial, { force: true });
  try { linkSync(from, partial); } catch { copyFileSync(from, partial, constants.COPYFILE_FICLONE); }
  chmodSync(partial, 0o755);
  renameSync(partial, to);
}

// An entry's last use, its `.meta`'s mtime, renewed as it's used: the sweep removes one unused
// for its age (`sweepRustCache`).
const renew = (entry) => {
  const now = new Date();
  try { utimesSync(`${entry}.meta`, now, now); } catch { /* no .meta */ }
};

// The kept binary of a key, put in place: false when none is kept.
export function fetchKept(kept, key, binary) {
  const entry = join(kept, key);
  if (!existsSync(entry)) return false;
  place(entry, binary);
  renew(entry);
  writeFileSync(recordOf(binary), key);
  return true;
}

// A binary just built: recorded beside it, and kept. Its provenance, for the sweep, is the test
// that built it, as a rust test's entry has, or outside a test the file it's built from
// (`file`), in the checkout the cache is in (its `.cache/rust/cache`, src/build_root.js): a
// worktree's entry outlives the worktree, and goes once that file changes there or is gone.
export function keep(kept, key, binary, file) {
  writeFileSync(recordOf(binary), key);
  const entry = join(kept, key);
  if (existsSync(entry)) { renew(entry); return; }
  mkdirSync(kept, { recursive: true });
  place(binary, entry);
  writeFileSync(`${entry}.meta`, JSON.stringify({ testFile: provenanceIn(kept, file), createdAt: Date.now() }));
}

function provenanceIn(kept, file) {
  let from = file;
  try { from = globalThis.expect.getState().testPath ?? file; } catch { /* not in a test */ }
  const rel = relative(CHECKOUT, from);
  if (rel.startsWith('..') || rel.startsWith(sep)) return from;
  return join(resolve(realpathSync(kept), '..', '..', '..'), rel);
}
