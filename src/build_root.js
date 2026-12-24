// Where builds are kept, for every checkout of the repo: `.cache/` in the main checkout (untracked,
// gitignored), found from any worktree through git's common directory, so a worktree made any way
// shares it. It holds the rust binaries the tests and plover build (`rust/cache`,
// __tests__/rust-cache.js, plover/kept_builds.mjs) and the workspaces the targets' runners build in
// (`rust/w<id>`, `erlang/w<id>`). A jest worker's workspace (a numeric id) is one for every
// checkout: every jest run holds the machine's test lock (__tests__/test_lock.js), so no two use it
// at once. A runner's outside jest (a review's probe, `report:shapes`) takes no lock, so its
// workspace is its checkout's own, named for it.
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

// The checkout this code runs from.
export const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The main checkout: the one git's common directory (its `.git`) is in. Outside a git checkout
// (a copy of the code), this one.
export const MAIN_CHECKOUT = mainCheckout();
function mainCheckout() {
  try {
    const common = resolve(CHECKOUT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: CHECKOUT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
    return basename(common) === '.git' ? dirname(common) : CHECKOUT;
  } catch {
    return CHECKOUT;
  }
}

export const BUILD_ROOT = join(MAIN_CHECKOUT, '.cache');

// The rust binaries kept, by the code they're built from.
export const RUST_CACHE = join(BUILD_ROOT, 'rust', 'cache');

// A runner's workspace for `target` (`rust`, `erlang`): a jest worker's shared, another's this
// checkout's.
export function workspaceOf(target, workerId) {
  const id = String(workerId);
  const own = /^\d+$/.test(id) ? '' : `-${createHash('sha256').update(CHECKOUT).digest('hex').slice(0, 8)}`;
  return join(BUILD_ROOT, target, `w${id}${own}`);
}
