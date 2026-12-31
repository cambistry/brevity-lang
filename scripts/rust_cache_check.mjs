// The rust tests' cache entries checked against their names, listed and never deleted: each
// binary carries the hash of the code it was built from (`markOf`, __tests__/rust-cache.js), and
// one whose mark isn't its name is another code's binary, a wrong answer to every test that
// reaches it. An entry with no mark (built before the mark, or one of wire's kept binaries,
// wire/kept_builds.mjs, whose key isn't its code's hash alone) can't be checked: counted.
//
//   npm run builds:check
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { RUST_CACHE } from '../src/build_root.js';
import { markOf } from '../__tests__/rust-cache.js';

const entries = readdirSync(RUST_CACHE).filter((n) => /^[0-9a-f]{16}$/.test(n));
const wrong = [];
let marked = 0;
for (const name of entries) {
  const path = join(RUST_CACHE, name);
  if (!statSync(path).isFile()) continue;
  const mark = markOf(readFileSync(path));
  if (mark === null) continue;
  marked++;
  if (mark !== name) wrong.push({ path, mark });
}
console.log(`${entries.length} entries in ${RUST_CACHE}: ${marked} marked, ${entries.length - marked} with no mark (unchecked)`);
for (const { path, mark } of wrong) console.log(`another code's binary: ${path} (built from ${mark})`);
if (!wrong.length) console.log('every marked entry is its own code\'s');
process.exitCode = wrong.length ? 1 : 0;
