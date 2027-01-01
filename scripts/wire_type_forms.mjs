// Rewrites JS sources' literal Wire type forms to the `=` forms of
// notes/wire-values-carry-their-heads-2027-01-01.md ("Type forms take `=` for `%`", "The service
// document writes each op as its `=f`"):
//   - a service document's op, a list of profiles, is its `=f` form:
//     `[{ args: ['Integer'], re: [':C'], writes: false }]` to `['=f', { args: 'Integer', re: ':C', writes: false }]`
//   - a profile's `args` and `re`, entry lists, in a tuple's form: two or more headed `'='`, one its
//     type alone, none `[]`; a reply's union of shapes each so written
//   - a term's definition (a document's `types`) likewise
//   - every `%t`, `%or`, `%opt`, `%f`, `%many` string to `=…`
// What it can't rewrite (a profile's `args` or `re` that isn't a literal list) it lists, for a hand.
//
//   node scripts/wire_type_forms.mjs <file>…     rewrites in place, prints each file changed
import { readFileSync, writeFileSync } from 'node:fs';
import * as acorn from 'acorn';

const TAG = /^[%=](t|or|opt|f|many)$/;
const PROFILE_KEYS = new Set(['args', 're', 'writes']);
const keyName = (p) => (p.type === 'Property' ? (p.key.type === 'Identifier' ? p.key.name : p.key.value) : null);
const isStr = (n) => n?.type === 'Literal' && typeof n.value === 'string';
const tagOf = (n) => (n?.type === 'ArrayExpression' && isStr(n.elements[0]) && TAG.test(n.elements[0].value) ? n.elements[0].value.slice(1) : null);
const isProfile = (n) => n?.type === 'ObjectExpression' && n.properties.length > 0
  && n.properties.every(p => PROFILE_KEYS.has(keyName(p)))
  && (n.properties.some(p => keyName(p) === 'writes') || n.properties.every(p => p.value.type === 'ArrayExpression'));

export function rewrite(src, file = '') {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true, allowReturnOutsideFunction: true });
  const todo = [];
  const q = (s) => `'${s}'`;

  // The node's text, each child rewritten.
  const text = (n) => {
    if (n === null) return '';
    // A call's own args are its (`fnOf([{ writes: true }])`), never a document's op.
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'fnOf') return spliced(n, (a) => (n.arguments.includes(a) && a.type === 'ArrayExpression' ? spliced(a) : undefined));
    if (n.type === 'ArrayExpression') {
      const tag = tagOf(n);
      if (tag === 'f') return spliced(n, (e) => (e === n.elements[0] ? q('=f') : isProfile(e) ? profile(e) : undefined));
      if (!tag && n.elements.length && n.elements.every(isProfile)) {
        const rest = spliced(n, profile).slice(1);
        return `[${q('=f')},${/^\s*\n/.test(rest) ? '' : ' '}${rest}`;
      }
    }
    if (n.type === 'Literal' && typeof n.value === 'string' && /^%(t|or|opt|f|many)$/.test(n.value)) return q(`=${n.value.slice(1)}`);
    if (n.type === 'Property' && keyName(n) === 'types' && n.value.type === 'ObjectExpression'
      && n.value.properties.length && n.value.properties.every(p => /^:/.test(keyName(p) ?? ''))) {
      const defs = n.value.properties;
      return spliced(n, (v) => (v !== n.value ? undefined
        : spliced(v, (p) => (defs.includes(p) ? spliced(p, (x) => (x === p.value ? slots(x, 'a term') : undefined)) : undefined))));
    }
    return spliced(n);
  };
  // `by(child)`: its text, or undefined for the child rewritten as any node is.
  const spliced = (n, by = () => undefined) => {
    const kids = [];
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(x => x && typeof x.type === 'string' && kids.push(x));
      else if (v && typeof v.type === 'string' && v !== n) kids.push(v);
    }
    kids.sort((a, b) => a.start - b.start);
    let out = '', at = n.start;
    for (const k of kids) { if (k.start < at) continue; out += src.slice(at, k.start) + (by(k) ?? text(k)); at = k.end; }
    return out + src.slice(at, n.end);
  };
  // An entry list as a tuple's form.
  const slots = (n, what) => {
    if (n.type !== 'ArrayExpression' || tagOf(n)) {
      todo.push(`${file}:${lineOf(n.start)}: ${what}'s slots, not a literal list: ${src.slice(n.start, n.end).slice(0, 80)}`);
      return text(n);
    }
    const els = n.elements.map(text);
    return els.length === 0 ? '[]' : els.length === 1 ? els[0] : `[${[q('='), ...els].join(', ')}]`;
  };
  const reply = (n) => {
    if (tagOf(n) === 'or') return `[${[q('=or'), ...n.elements.slice(1).map(m => (m.type === 'ArrayExpression' && !tagOf(m) ? slots(m, 'a reply shape') : text(m)))].join(', ')}]`;
    return slots(n, 'a reply');
  };
  const profile = (o) => spliced(o, (p) => (p.type !== 'Property' ? undefined
    : keyName(p) === 'args' ? spliced(p, (v) => (v === p.value ? slots(v, 'args') : undefined))
      : keyName(p) === 're' ? spliced(p, (v) => (v === p.value ? reply(v) : undefined)) : undefined));
  const lineOf = (i) => src.slice(0, i).split('\n').length;

  return { out: text(ast), todo };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const todo = [];
  for (const f of process.argv.slice(2)) {
    const src = readFileSync(f, 'utf8');
    const r = rewrite(src, f);
    todo.push(...r.todo);
    if (r.out !== src) { writeFileSync(f, r.out); console.log(f); }
  }
  if (todo.length) { console.error(`by hand:\n${todo.join('\n')}`); process.exitCode = 1; }
}
