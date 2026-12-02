// Counts the distinct runtime sources each test file compiles: each is one Rust build.
// Reads the log BV_FIXTURE_AUDIT wrote (__tests__/helpers.js) and lists the files over the
// limit, one script per describe and at most 3 per file, but for the accepted exceptions.
import fs from 'fs';
import path from 'path';

const LIMIT = 3;
// Files whose fixtures are the thing under test (a file has one tail return; a document given in
// the header and through options.remotes), or the DOM's own suites.
const EXCEPTIONS = [/\.dom\.test\.js$/, /\.browser\.test\.js$/, /keywords\/return_as\.test\.js$/, /types\/type_coercion\.test\.js$/];

const [, , log, ...flags] = process.argv;
const counts = new Map();
for (const line of fs.readFileSync(log, 'utf8').trim().split('\n')) {
  const [file, hash] = line.split('\t');
  (counts.get(file) ?? counts.set(file, new Set()).get(file)).add(hash);
}
const rows = [...counts].map(([f, s]) => [path.relative(process.cwd(), f), s.size]).sort((a, b) => b[1] - a[1]);
const over = rows.filter(([f, n]) => n > LIMIT && !EXCEPTIONS.some(re => re.test(f)));
for (const [f, n] of flags.includes('--all') ? rows : over) console.log(`${String(n).padStart(3)}  ${f}`);
if (over.length) { console.error(`${over.length} files over ${LIMIT} runtime fixtures`); process.exit(1); }
