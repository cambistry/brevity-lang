#!/usr/bin/env node
// What codegen reads and decides that it shouldn't (notes/codegen-decides-nothing-2026-12-22.md,
// decision 6): in each src/codegen file, by the named function it stands in, each read of a type
// field other than `ty`, each `'Anything'` given where a type is missing or written as a type
// field, each call of a front-end typer, and each call of a front-end function that reads a type
// field itself (helperReaders). __tests__/codegen/decides_nothing.test.js holds them to the allowlist beside
// it, each place naming the ticket that removes it.
//
//   node scripts/codegen_reads.mjs           the places as they stand, against the allowlist
//   node scripts/codegen_reads.mjs --write   the allowlist rewritten to them, tickets kept
//
// A place the allowlist hasn't seen is written with the ticket of its kind (TICKETS): check it.

import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import * as espree from 'espree';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ALLOWLIST = join(ROOT, '__tests__', 'codegen', 'decides_nothing_allowlist.json');

// The type fields the typer's `ty` replaces: `typeEnc`, `typeNameEnc`, and each `…TypeEnc`
// (`resultTypeEnc`, `outerTypeEnc`, `paramTypeEnc`, `targetTypeEnc`, …), `shapeEnc`,
// `attestedAsEnc`, `__asTypesEnc`.
export const isTypeField = (name) => typeof name === 'string'
  && (/^(typeEnc|typeNameEnc|shapeEnc|attestedAsEnc|__asTypesEnc)$/.test(name) || /TypeEnc$/.test(name));

// The front end's modules that type: what codegen imports from them is a typer, unless it only
// reads the tree's shape or a type's structure (NOT_TYPERS).
const TYPER_MODULES = new Set(['type_infer.js', 'typing.js', 'return_shapes.js', 'call_types.js', 'as_check.js', 'validate.js']);
const NOT_TYPERS = new Set([
  'bodyValue', 'bodied', 'withTailReply', // a body's last line; a lambda as one with a body
  'isFunctionValue', 'isOneValue', // read `functionValue`, which the front end set
  'withoutNull', 'nullableElement', // a type's algebra
  'readRemote', // a remote's document, emitted as data
]);

// The front end's other functions that read a type field besides `ty`, or give `'Anything'` for a
// missing type, themselves or through what they call: a codegen call of one reads that type too.
// Keyed `<module path from src>:<name>`; a typer module's functions are typers, counted as such.
let readersMemo = null;
export function helperReaders() {
  if (readersMemo) return readersMemo;
  const src = join(ROOT, 'src');
  const files = readdirSync(src).filter(f => f.endsWith('.js') && !TYPER_MODULES.has(f));
  const reads = new Set(); // `<file>:<fn>` that read directly
  const calls = new Map(); // `<file>:<fn>` -> Set of `<file>:<fn>` it calls
  for (const f of files) {
    const ast = espree.parse(readFileSync(join(src, f), 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
    const imported = new Map();
    for (const st of ast.body) {
      if (st.type !== 'ImportDeclaration') continue;
      const at = relative(src, resolve(src, st.source.value));
      if (at.includes('/') || at.startsWith('..') || TYPER_MODULES.has(at)) continue;
      for (const sp of st.specifiers) if (sp.imported) imported.set(sp.local.name, `${at}:${sp.imported.name}`);
    }
    const tops = new Map();
    for (const st of ast.body) {
      const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
      if (d?.type === 'FunctionDeclaration' && d.id) tops.set(d.id.name, d);
      if (d?.type === 'VariableDeclaration') for (const v of d.declarations) {
        if (v.id.type === 'Identifier' && (v.init?.type === 'ArrowFunctionExpression' || v.init?.type === 'FunctionExpression')) tops.set(v.id.name, v.init);
      }
    }
    for (const [name, fn] of tops) {
      const id = `${f}:${name}`;
      const out = new Set();
      visit(fn, null, (node, parent) => {
        if (readsTypeField(node, parent)) reads.add(id);
        if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
          const c = node.callee.name;
          if (tops.has(c) && c !== name) out.add(`${f}:${c}`);
          else if (imported.has(c)) out.add(imported.get(c));
        }
      });
      calls.set(id, out);
    }
  }
  const memo = new Map();
  const reader = (id, seen = new Set()) => {
    if (memo.has(id)) return memo.get(id);
    if (seen.has(id)) return false;
    seen.add(id);
    const r = reads.has(id) || [...(calls.get(id) || [])].some(c => reader(c, seen));
    if (r || seen.size === 1) memo.set(id, r);
    return r;
  };
  readersMemo = new Set([...calls.keys()].filter(id => !FRONT_END.has(id) && reader(id)));
  return readersMemo;
}

// A node that reads a type field besides `ty`. (A type's algebra giving `'Anything'`, `listElement`
// of a non-List, reads no node: its caller's read of the field is counted where it stands.)
function readsTypeField(node, parent) {
  if (node.type === 'MemberExpression') return isTypeField(keyName(node.property, node.computed));
  if (node.type === 'Property' && parent?.type === 'ObjectPattern') return isTypeField(keyName(node.key, node.computed));
  if (node.type === 'Literal' && isTypeField(node.value)) return !(parent?.type === 'MemberExpression' && parent.property === node) && !(parent?.type === 'Property' && parent.key === node);
  return false;
}

// `typeNameEnc: 'Anything'`, `ty: 'Anything'`: a type field written as `'Anything'`.
const anythingWritten = (node) => {
  const name = keyName(node.key, node.computed);
  return (name === 'ty' || isTypeField(name)) && isAnything(node.value);
};

function visit(node, parent, f) {
  if (!node || typeof node.type !== 'string') return;
  f(node, parent);
  for (const [k, v] of Object.entries(node)) {
    if (k === 'parent' || !v || typeof v !== 'object') continue;
    if (Array.isArray(v)) v.forEach(c => visit(c, node, f));
    else visit(v, node, f);
  }
}

// The front end's entry points, which compile a program (the browser's compiler, src/codegen/browser/
// brevity.js, runs them): they read no node of the program being generated.
const FRONT_END = new Set(['parser.js:parse', 'extract_passes.js:runExtractPasses', 'compile_ast.js:compileAst']);

// Typers in other modules: `literalsType` types a literal by its kind, `assignable` picks what a
// type is taken by (src/codegen/constructor_clauses.js chooses a constructor's clause with it).
const TYPER_FNS = new Set(['assignable.js:literalsType', 'assignable.js:assignable']);

// The ticket each kind of place is removed by, for a place the allowlist hasn't named.
export const TICKETS = {
  field: 'ty-is-the-one-type-field',
  anything: 'ty-is-the-one-type-field',
  typer: 'the-front-end-types-once',
  helper: 'ty-is-the-one-type-field',
};

export function codegenFiles(dir = join(ROOT, 'src', 'codegen')) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return codegenFiles(path);
    return e.name.endsWith('.js') && !e.name.startsWith('jest.') ? [path] : [];
  });
}

const isAnything = (n) => n?.type === 'Literal' && n.value === 'Anything';
const keyName = (n, computed) => (computed ? (n?.type === 'Literal' ? n.value : null) : n?.type === 'Identifier' || n?.type === 'PrivateIdentifier' ? n.name : null);

// The places in one file's source (at `file`, for its imports): [{ fn, kind, n }], `kind` as `field:<name>`, `anything`,
// `typer:<name>` or `helper:<name>`, `fn` the nearest named function around it (`(module)` at its top).
export function placesIn(source, file) {
  const ast = espree.parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const typers = new Set();
  const helpers = new Set();
  const readers = helperReaders();
  for (const st of ast.body) {
    if (st.type !== 'ImportDeclaration') continue;
    const at = relative(join(ROOT, 'src'), resolve(dirname(file), st.source.value));
    if (TYPER_MODULES.has(at)) {
      for (const sp of st.specifiers) if (!NOT_TYPERS.has(sp.imported?.name ?? sp.local.name)) typers.add(sp.local.name);
    } else {
      for (const sp of st.specifiers) {
        if (sp.imported && TYPER_FNS.has(`${at}:${sp.imported.name}`)) typers.add(sp.local.name);
        else if (sp.imported && readers.has(`${at}:${sp.imported.name}`)) helpers.add(sp.local.name);
      }
    }
  }
  const counts = new Map();
  const add = (fn, kind) => { const k = `${fn}\u0000${kind}`; counts.set(k, (counts.get(k) || 0) + 1); };
  const nameOf = (node, parent) => {
    if (node.id?.name) return node.id.name;
    if (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier') return parent.id.name;
    if ((parent?.type === 'Property' || parent?.type === 'MethodDefinition' || parent?.type === 'PropertyDefinition') && parent.value === node) return keyName(parent.key, parent.computed);
    if (parent?.type === 'AssignmentExpression' && parent.right === node) return parent.left.type === 'MemberExpression' ? keyName(parent.left.property, parent.left.computed) : parent.left.name;
    return null;
  };
  const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
  const walk = (node, parent, fn) => {
    if (!node || typeof node.type !== 'string') return;
    if (FUNCTIONS.has(node.type)) fn = nameOf(node, parent) ?? fn;
    if (node.type === 'MemberExpression') {
      const name = keyName(node.property, node.computed);
      if (isTypeField(name)) add(fn, `field:${name}`);
    } else if (node.type === 'Property' && parent?.type === 'ObjectPattern') {
      const name = keyName(node.key, node.computed);
      if (isTypeField(name)) add(fn, `field:${name}`);
    } else if (node.type === 'Literal' && isTypeField(node.value) && !(parent?.type === 'MemberExpression' && parent.property === node) && !(parent?.type === 'Property' && parent.key === node)) {
      // A field named by a string: `n[k]` over `['typeEnc', …]`, `k === 'typeNameEnc'`.
      add(fn, `field:${node.value}`);
    } else if (node.type === 'LogicalExpression' && (node.operator === '??' || node.operator === '||') && isAnything(node.right)) {
      add(fn, 'anything');
    } else if (node.type === 'ConditionalExpression' && (isAnything(node.consequent) || isAnything(node.alternate))) {
      add(fn, 'anything');
    } else if (node.type === 'AssignmentPattern' && isAnything(node.right)) {
      add(fn, 'anything');
    } else if (node.type === 'Property' && parent?.type === 'ObjectExpression' && anythingWritten(node)) {
      add(fn, 'anything');
    } else if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && typers.has(node.callee.name)) {
      add(fn, `typer:${node.callee.name}`);
    } else if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && helpers.has(node.callee.name)) {
      add(fn, `helper:${node.callee.name}`);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'parent' || !v || typeof v !== 'object') continue;
      if (Array.isArray(v)) v.forEach(c => walk(c, node, fn));
      else walk(v, node, fn);
    }
  };
  walk(ast, null, '(module)');
  return [...counts].map(([k, n]) => { const [fn, kind] = k.split('\u0000'); return { fn, kind, n }; });
}

// Every place in codegen, by file (relative to the repo), function and kind.
export function places() {
  return codegenFiles().flatMap(path => placesIn(readFileSync(path, 'utf8'), path).map(p => ({ file: relative(ROOT, path), ...p })))
    .sort((a, b) => a.file.localeCompare(b.file) || a.fn.localeCompare(b.fn) || a.kind.localeCompare(b.kind));
}

const key = (p) => `${p.file} ${p.fn} ${p.kind}`;

// The places against the allowlist: those over it (new, or more than it holds) and those under it
// (fewer, or gone: the allowlist is shrunk to them).
export function against(found, allowed) {
  const was = new Map(allowed.map(p => [key(p), p]));
  const now = new Map(found.map(p => [key(p), p]));
  const over = found.filter(p => p.n > (was.get(key(p))?.n ?? 0)).map(p => ({ ...p, allowed: was.get(key(p))?.n ?? 0 }));
  const under = allowed.filter(p => p.n > (now.get(key(p))?.n ?? 0)).map(p => ({ ...p, found: now.get(key(p))?.n ?? 0 }));
  return { over, under };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const allowed = JSON.parse(readFileSync(ALLOWLIST, 'utf8'));
  const found = places();
  if (process.argv.includes('--write')) {
    const ticketOf = new Map(allowed.map(p => [key(p), p.ticket]));
    const rows = found.map(p => ({ ...p, ticket: ticketOf.get(key(p)) ?? TICKETS[p.kind.split(':')[0]] }));
    writeFileSync(ALLOWLIST, `[\n${rows.map(r => `  ${JSON.stringify(r)}`).join(',\n')}\n]\n`);
    console.log(`${rows.length} places written`);
  } else {
    const { over, under } = against(found, allowed);
    for (const p of over) console.log(`over  ${key(p)}: ${p.n}, allowed ${p.allowed}`);
    for (const p of under) console.log(`under ${key(p)}: ${p.found}, allowed ${p.n}`);
    const byTicket = {};
    for (const p of allowed) byTicket[p.ticket] = (byTicket[p.ticket] || 0) + p.n;
    console.log(byTicket);
  }
}
