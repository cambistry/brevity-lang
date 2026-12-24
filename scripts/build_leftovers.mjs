// The builds no code reads, listed for deletion and never deleted: in each checkout (`git worktree
// list`), the rust cache and runners' workspaces kept in the checkout itself (`rust/cache`,
// `rust/w*`, `erlang/w*`), which every checkout shares in the main checkout's `.cache/`
// (src/build_root.js); and in `.cache/`, a workspace named for a checkout that's gone.
//
//   npm run builds:leftovers
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { existsSync, lstatSync, readdirSync } from 'fs';
import { join } from 'path';
import { BUILD_ROOT, CHECKOUT } from '../src/build_root.js';

const checkouts = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: CHECKOUT, encoding: 'utf8' })
  .split('\n').filter(l => l.startsWith('worktree ')).map(l => l.slice('worktree '.length));
const size = (p) => execFileSync('du', ['-sh', p], { encoding: 'utf8' }).split('\t')[0].trim();

const leftovers = [];
for (const c of checkouts) {
  for (const target of ['rust', 'erlang']) {
    const dir = join(c, target);
    if (!existsSync(dir)) continue;
    for (const n of readdirSync(dir)) {
      if (!/^w/.test(n) && !(target === 'rust' && n === 'cache')) continue;
      const p = join(dir, n);
      // A link to the shared cache holds nothing of its own.
      leftovers.push(lstatSync(p).isSymbolicLink() ? `${p} (a link)` : `${p} (${size(p)})`);
    }
  }
}
// A workspace of a runner outside jest is named for its checkout: one for a checkout not listed.
const named = new Set(checkouts.map(c => createHash('sha256').update(c).digest('hex').slice(0, 8)));
for (const target of ['rust', 'erlang']) {
  const dir = join(BUILD_ROOT, target);
  if (!existsSync(dir)) continue;
  for (const n of readdirSync(dir)) {
    const m = /^w.+-([0-9a-f]{8})$/.exec(n);
    if (m && !named.has(m[1])) leftovers.push(`${join(dir, n)} (${size(join(dir, n))}, its checkout is gone)`);
  }
}
console.log(leftovers.length ? `No code reads these; each can be deleted:\n${leftovers.map(l => `  ${l}`).join('\n')}` : 'No leftover builds.');
