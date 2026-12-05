// A preamble shaken to what a program uses: the runtime a target emits before a
// program's own code, cut into its top-level units, and only the units the program
// reaches kept, through the units they reach in turn. notes/bundle-size-stratification-2026-05-09.md.
//
// A unit is a top-level declaration, from a line at column 0 that a target's `starts`
// recognises to the next one, with the comment lines just above it. A unit is reached
// when one of its names appears as a word in the program or in a unit kept: a name in a
// string counts too, so a name built at run time from parts is the one way to miss.
// Text before the first unit is always kept.

// A word: not preceded or followed by an identifier's character.
const wordRe = (name) => new RegExp(`(?<![\\w$])${name.replace(/[$]/g, '\\$')}(?![\\w$])`);

// `starts(line)`: the names a line at column 0 declares, or null when it starts no unit.
// `isComment(line)`: whether a line at column 0 is a comment, kept with the unit below it.
export function units(text, starts, isComment) {
  const lines = text.split('\n');
  const out = [];
  let head = [];
  let pending = [];
  let cur = null;
  for (const line of lines) {
    const names = /^\S/.test(line) ? starts(line) : null;
    if (names) {
      if (cur) out.push(cur);
      cur = { names, lines: [...pending, line] };
      pending = [];
    } else if (/^\S/.test(line) && isComment(line)) {
      pending.push(line);
    } else if (pending.length) {
      // A comment not right above a declaration belongs to what it follows.
      (cur ? cur.lines : head).push(...pending, line);
      pending = [];
    } else {
      (cur ? cur.lines : head).push(line);
    }
  }
  (cur ? cur.lines : head).push(...pending);
  if (cur) out.push(cur);
  return { head: head.join('\n'), units: out.map(u => ({ names: u.names, code: u.lines.join('\n') })) };
}

// The preamble's units the program reaches, in their order.
export function shake(preamble, program, starts, isComment) {
  return reachFrom(preamble, [program], starts, isComment);
}

// A whole file shaken from its roots: the units named by `roots`, and what they reach.
export function shakeFrom(text, roots, starts, isComment) {
  const { units: us } = units(text, starts, isComment);
  const named = us.filter(u => u.names.some(n => roots.includes(n))).map(u => u.code);
  return reachFrom(text, named, starts, isComment);
}

// A unit with no names (an import) is always kept, as the text before the first unit is.
function reachFrom(text, from, starts, isComment) {
  const { head, units: us } = units(text, starts, isComment);
  const kept = new Set(us.flatMap((u, i) => (u.names.length === 0 ? [i] : [])));
  const res = us.map(u => u.names.map(wordRe));
  let reach = [...from, head, ...[...kept].map(i => us[i].code)];
  while (reach.length) {
    const found = [];
    us.forEach((u, i) => {
      if (kept.has(i)) return;
      if (res[i].some(re => reach.some(t => re.test(t)))) { kept.add(i); found.push(u.code); }
    });
    reach = found;
  }
  return [head, ...us.filter((_, i) => kept.has(i)).map(u => u.code)].filter(s => s.trim() !== '').join('\n');
}

// JavaScript: `function f`, `async function f`, `class C`, `const|let|var x`, and a
// destructuring `const { a, b: c } =` or `const [a, b] =`.
export function jsStarts(line) {
  let m = line.match(/^(?:export\s+)?(?:async\s+)?function\s*\*?\s*([\w$]+)/) || line.match(/^(?:export\s+)?class\s+([\w$]+)/);
  if (m) return [m[1]];
  m = line.match(/^(?:export\s+)?(?:const|let|var)\s+([\w$]+)/);
  if (m) return [m[1]];
  m = line.match(/^(?:export\s+)?(?:const|let|var)\s+[{[]([^=]*)[}\]]\s*=/);
  if (m) return m[1].split(',').map(p => p.split(':').pop().trim().replace(/=.*$/, '').trim()).filter(Boolean);
  return null;
}
export const jsIsComment = (line) => /^\/\//.test(line) || /^\/\*/.test(line);

// Rust: `fn`, `struct`, `enum`, `trait`, `type`, `const`, `static`, `macro_rules!`, each
// maybe `pub`; an `impl`, of a trait or not, by the type it's for: a trait's methods are
// called with no word for it (`collect` builds by `FromIterator`), so a type brings every
// impl it has, and an impl the trait. A `use` has no name: it is always kept.
export function rustStarts(line) {
  if (/^(?:pub(?:\([^)]*\))?\s+)?use\s/.test(line)) return [];
  let m = line.match(/^impl(?:<[^>]*>)?\s+[^{]*?\sfor\s+&?(?:'\w+\s+)?([\w:]+)/);
  if (m) return [m[1].split('::').pop()];
  m = line.match(/^impl(?:<[^>]*>)?\s+([\w]+)/);
  if (m) return [m[1]];
  m = line.match(/^(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:fn|struct|enum|trait|type|const|static|union)\s+([\w]+)/);
  if (m) return [m[1]];
  m = line.match(/^macro_rules!\s*([\w]+)/);
  if (m) return [m[1]];
  return null;
}
export const rustIsComment = (line) => /^\/\//.test(line) || /^#\[/.test(line);
