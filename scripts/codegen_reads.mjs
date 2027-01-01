#!/usr/bin/env node
// What codegen reads and decides that it shouldn't (notes/codegen-decides-nothing-2026-12-22.md,
// decision 6): in each src/codegen file, by the named function it stands in, each read of a type
// field other than `ty`, each `'Anything'` given as a type (givesType), and each reference to a
// front-end typer or to a front-end function that reads a type field itself (helperReaders), and
// each read of a field a front-end pass sets that the tree's contract doesn't hold (src/tree_contract.js).
// __tests__/codegen/decides_nothing.test.js holds them to the allowlist beside it, each place
// naming the ticket that removes it.
//
//   node scripts/codegen_reads.mjs           the places as they stand, against the allowlist
//   node scripts/codegen_reads.mjs --write   the allowlist rewritten to them, tickets kept
//
// A place the allowlist hasn't seen is written with the ticket of its kind (TICKETS): check it.

import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import * as espree from 'espree';
import { UNCONTRACTED } from '../src/tree_contract.js';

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
  'withoutNull', 'nullableElement', 'collapse', // a type's algebra (`collapse`, an entry list as one value)
  'readRemote', // a remote's document, emitted as data
]);

// The front end's other functions that read a type field besides `ty`, or give `'Anything'` for a
// missing type, themselves or through what they call: a codegen call of one reads that type too.
// Keyed `<module path from src>:<name>`; a typer module's functions are typers, counted as such.
// `sources` (`{ 'a.js': text }`) in place of src/'s files, for a test.
let readersMemo = null;
export function helperReaders(sources = null) {
  if (readersMemo && !sources) return readersMemo;
  const src = join(ROOT, 'src');
  const files = Object.keys(sources ?? {}).length ? Object.keys(sources) : readdirSync(src).filter(f => f.endsWith('.js') && !TYPER_MODULES.has(f));
  const reads = new Set(); // `<file>:<fn>` that read directly
  const calls = new Map(); // `<file>:<fn>` -> Set of `<file>:<fn>` it calls
  for (const f of files) {
    const ast = espree.parse(sources?.[f] ?? readFileSync(join(src, f), 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
    const tops = new Map();
    for (const st of ast.body) {
      const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
      if (d?.type === 'FunctionDeclaration' && d.id) tops.set(d.id.name, d);
      if (d?.type === 'VariableDeclaration') for (const v of d.declarations) {
        if (v.id.type === 'Identifier' && (v.init?.type === 'ArrowFunctionExpression' || v.init?.type === 'FunctionExpression')) tops.set(v.id.name, v.init);
      }
    }
    const refOf = references(ast, join(src, f), [...tops.keys()]);
    for (const [name, fn] of tops) {
      const id = `${f}:${name}`;
      const out = new Set();
      // What it calls or hands on, by name, through a namespace or an alias.
      visit(fn, null, (node, parent) => {
        if (readsTypeField(node, parent)) reads.add(id);
        const key = refOf(node);
        if (key && key !== id && !TYPER_MODULES.has(key.split(':')[0])) out.add(key);
      });
      calls.set(id, out);
    }
  }
  // A reader is one that reads, or calls one that does: from those that read, back along each call.
  const callers = new Map();
  for (const [id, out] of calls) for (const c of out) (callers.get(c) ?? callers.set(c, new Set()).get(c)).add(id);
  const isReader = new Set();
  const queue = [...reads].filter(id => !FRONT_END.has(id));
  while (queue.length) {
    const id = queue.pop();
    if (isReader.has(id)) continue;
    isReader.add(id);
    for (const c of callers.get(id) ?? []) if (!FRONT_END.has(c)) queue.push(c);
  }
  const found = new Set([...calls.keys()].filter(id => isReader.has(id)));
  if (!sources) readersMemo = found;
  return found;
}

// What each reference in a module names of another's, or of its own: `<module path from src>:<name>`.
// A named import, a namespace's member (`TI.oneTy`), an alias of either in the scope it's declared
// in (`const f = rustNameTy`, `const { rustNameTy: r } = SH`), and with `tops`, the module's own
// top-level functions. A param or local of the same name shadows it. `refOf(node)` gives what a
// reference names, or null; the declarations themselves (imports, an alias's two sides) are none.
function references(ast, file, tops = null) {
  const src = join(ROOT, 'src');
  const top = new Map(); // local name -> key, or null where shadowed
  const spaces = new Map(); // namespace's local name -> module
  for (const st of ast.body) {
    if (st.type !== 'ImportDeclaration') continue;
    const at = relative(src, resolve(dirname(file), st.source.value));
    for (const sp of st.specifiers) {
      if (sp.type === 'ImportNamespaceSpecifier') spaces.set(sp.local.name, at);
      else if (sp.imported) top.set(sp.local.name, `${at}:${sp.imported.name}`);
    }
  }
  if (tops) for (const name of tops) if (!top.has(name)) top.set(name, `${relative(src, file)}:${name}`);
  const refs = new WeakMap();
  const skip = new WeakSet();
  const lookup = (name, chain) => {
    for (let i = chain.length - 1; i >= 0; i--) if (chain[i].has(name)) return chain[i].get(name);
    return undefined;
  };
  const named = (node, chain) => {
    if (node?.type === 'Identifier') return lookup(node.name, chain) ?? null;
    if (node?.type === 'MemberExpression' && !node.computed && node.object.type === 'Identifier'
      && lookup(node.object.name, chain) === undefined && spaces.has(node.object.name)) {
      return `${spaces.get(node.object.name)}:${node.property.name}`;
    }
    return null;
  };
  const shadow = (pattern, scope) => {
    if (!pattern) return;
    if (pattern.type === 'Identifier') scope.set(pattern.name, null);
    else if (pattern.type === 'ObjectPattern') pattern.properties.forEach(p => shadow(p.type === 'RestElement' ? p.argument : p.value, scope));
    else if (pattern.type === 'ArrayPattern') pattern.elements.forEach(e => shadow(e, scope));
    else if (pattern.type === 'AssignmentPattern') shadow(pattern.left, scope);
    else if (pattern.type === 'RestElement') shadow(pattern.argument, scope);
  };
  const walk = (node, parent, chain) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'ImportDeclaration') return;
    if (FUNCTION_TYPES.has(node.type)) {
      if (node.id && node.type !== 'FunctionDeclaration') skip.add(node.id);
      const scope = new Map();
      node.params.forEach(p => shadow(p, scope));
      chain = [...chain, scope];
    }
    if (node.type === 'VariableDeclarator' && node.init) {
      const scope = chain[chain.length - 1];
      if (node.id.type === 'Identifier') {
        const key = named(node.init, chain);
        // A top-level function declared so (`const encOf = (r) => …`) keeps its own name.
        if (key || !(scope === top && tops?.includes(node.id.name))) scope.set(node.id.name, key);
        skip.add(node.id);
        if (key) skip.add(node.init);
      } else if (node.id.type === 'ObjectPattern' && node.init.type === 'Identifier' && spaces.has(node.init.name)) {
        for (const p of node.id.properties) {
          if (p.type !== 'Property' || p.value.type !== 'Identifier') { shadow(p, scope); continue; }
          scope.set(p.value.name, `${spaces.get(node.init.name)}:${keyName(p.key, p.computed)}`);
          skip.add(p.value); skip.add(p.key);
        }
        skip.add(node.init);
      } else {
        shadow(node.id, scope);
      }
    }
    if (!skip.has(node) && (node.type === 'Identifier' || node.type === 'MemberExpression') && isReference(node, parent)) {
      const key = named(node, chain);
      if (key) refs.set(node, key);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'parent' || !v || typeof v !== 'object') continue;
      if (Array.isArray(v)) v.forEach(c => walk(c, node, chain));
      else walk(v, node, chain);
    }
  };
  walk(ast, null, [top]);
  return (node) => refs.get(node) ?? null;
}

// Whether an Identifier stands as a reference: not a member's or key's name, a declaration's id,
// or a param.
function isReference(node, parent) {
  if (node.type !== 'Identifier') return true;
  if (parent?.type === 'MemberExpression' && parent.property === node && !parent.computed) return false;
  if (parent?.type === 'Property' && parent.key === node && !parent.computed && !parent.shorthand) return false;
  if ((parent?.type === 'VariableDeclarator' || FUNCTION_TYPES.has(parent?.type)) && parent.id === node) return false;
  if (FUNCTION_TYPES.has(parent?.type) && parent.params.includes(node)) return false;
  if (parent?.type === 'MethodDefinition' || parent?.type === 'PropertyDefinition') return parent.key !== node;
  return true;
}

const FUNCTION_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

// A node that reads a type field besides `ty`. (A type's algebra giving `'Anything'`, `listElement`
// of a non-List, reads no node: its caller's read of the field is counted where it stands.)
function readsTypeField(node, parent) {
  if (node.type === 'MemberExpression') return isTypeField(keyName(node.property, node.computed));
  if (node.type === 'Property' && parent?.type === 'ObjectPattern') return isTypeField(keyName(node.key, node.computed));
  if (node.type === 'Literal' && isTypeField(node.value)) return !(parent?.type === 'MemberExpression' && parent.property === node) && !(parent?.type === 'Property' && parent.key === node);
  return false;
}

// Whether an `'Anything'` gives a type, wherever it stands: a fallback, an argument, an entry's
// value, a return, a type field written. Not one compared (`=== 'Anything'`, a `case`, `.includes`,
// `.has`), a key, or a name in a set of names (an array of literals alone): those name the type,
// and decide nothing.
const COMPARES = new Set(['==', '===', '!=', '!==']);
const TESTS = new Set(['includes', 'has', 'indexOf']);
function givesType(node, parent) {
  if (parent?.type === 'BinaryExpression' && COMPARES.has(parent.operator)) return false;
  if (parent?.type === 'SwitchCase' && parent.test === node) return false;
  if (parent?.type === 'Property' && parent.key === node) return false;
  if (parent?.type === 'MemberExpression' && parent.property === node) return false;
  if (parent?.type === 'ArrayExpression' && parent.elements.every(e => e?.type === 'Literal')) return false;
  if (parent?.type === 'CallExpression' && parent.callee.type === 'MemberExpression' && TESTS.has(keyName(parent.callee.property, parent.callee.computed))) return false;
  return true;
}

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
const FRONT_END = new Set(['extract.js:extract', 'parser.js:parse', 'extract_passes.js:runExtractPasses', 'compile_ast.js:compileAst']);

// Typers in other modules: `literalsType` types a literal by its kind, `assignable` picks what a
// type is taken by (src/codegen/constructor_clauses.js chooses a constructor's clause with it).
const TYPER_FNS = new Set(['assignable.js:literalsType', 'assignable.js:assignable']);

// The ticket each kind of place is removed by, for a place the allowlist hasn't named.
export const TICKETS = {
  field: 'an-anything-tag-left-in-a-runtime-is-each-decided',
  anything: 'an-anything-tag-left-in-a-runtime-is-each-decided',
  typer: 'the-front-end-types-once',
  helper: 'an-anything-tag-left-in-a-runtime-is-each-decided',
  read: (name) => UNCONTRACTED[name],
};
const ticketFor = (kind) => { const [k, name] = kind.split(':'); const t = TICKETS[k]; return typeof t === 'function' ? t(name) : t; };

// The fields front-end passes set on the tree, besides the parser's structure and the type fields
// counted as such: each `x.f = …`, `Object.defineProperty(x, 'f', …)`, and key of an object
// literal (a node's, or a record the tree holds: a dependency's `wireTarget`). Structure is what
// the parser builds a node with: a key of an object literal in the parser's modules (ast.js's
// constructors, the parser's node literals). A field the parser sets on a node it has built
// (`classNode.singletonOf = …`) is lowering, the parser's own pass, and counted as a pass's.
// `sources` (`{ 'a.js': text }`) in place of src/'s files, for a test.
const PARSER = new Set(['parser.js', 'parser_types.js', 'parser_interface.js', 'lexer.js', 'ast.js']);
export function treeFields(sources = null) {
  const files = sources ?? Object.fromEntries(readdirSync(join(ROOT, 'src')).filter(f => f.endsWith('.js'))
    .map(f => [f, readFileSync(join(ROOT, 'src', f), 'utf8')]));
  // `{ set, literal }`: the names a module sets on what it holds, and the keys of its object literals.
  const writes = (source) => {
    const set = new Set();
    const literal = new Set();
    const isDefine = (n) => n?.type === 'CallExpression' && n.callee.type === 'MemberExpression'
      && keyName(n.callee.property, n.callee.computed) === 'defineProperty';
    visit(espree.parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), null, (n, parent) => {
      if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression') set.add(keyName(n.left.property, n.left.computed));
      if (isDefine(n) && n.arguments[1]?.type === 'Literal') set.add(n.arguments[1].value);
      // A property's descriptor (`{ value, enumerable }`) is no field of the tree's.
      if (n.type === 'ObjectExpression' && !(isDefine(parent) && parent.arguments[2] === n)) for (const q of n.properties) if (q.type === 'Property') literal.add(keyName(q.key, q.computed));
    });
    const named = (xs) => new Set([...xs].filter(name => typeof name === 'string'));
    return { set: named(set), literal: named(literal) };
  };
  const all = Object.entries(files).map(([f, src]) => [f, writes(src)]);
  const structure = new Set(all.filter(([f]) => PARSER.has(f)).flatMap(([, w]) => [...w.literal]));
  return new Set(all.flatMap(([f, w]) => [...w.set, ...(PARSER.has(f) ? [] : w.literal)])
    .filter(name => !structure.has(name) && !isTypeField(name)));
}

// The fields codegen reads of `fields` (a set of names), anywhere: a member read that isn't a call,
// or a destructured key. For the contract's check: each is contracted or UNCONTRACTED.
export function codegenReadsOf(fields) {
  const found = new Set();
  for (const path of codegenFiles()) {
    visit(espree.parse(readFileSync(path, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' }), null, (n, parent) => {
      const name = fieldRead(n, parent);
      if (name !== null && fields.has(name)) found.add(name);
    });
  }
  return found;
}

// The field a node reads, when it reads one of the tree's: `x.f` not called (`x.f()` is a method),
// or `{ f }` destructured.
function fieldRead(node, parent) {
  if (node.type === 'MemberExpression' && !(parent?.type === 'CallExpression' && parent.callee === node)) return keyName(node.property, node.computed);
  if (node.type === 'Property' && parent?.type === 'ObjectPattern') return keyName(node.key, node.computed);
  return null;
}

// The codegen's own files: not a library vendored beside it (src/codegen/browser/vendor/).
export function codegenFiles(dir = join(ROOT, 'src', 'codegen')) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'vendor' ? [] : codegenFiles(path);
    return e.name.endsWith('.js') && !e.name.startsWith('jest.') ? [path] : [];
  });
}

const isAnything = (n) => n?.type === 'Literal' && n.value === 'Anything';
const keyName = (n, computed) => (computed ? (n?.type === 'Literal' ? n.value : null) : n?.type === 'Identifier' || n?.type === 'PrivateIdentifier' ? n.name : null);

// The places in one file's source (at `file`, for its imports): [{ fn, kind, n }], `kind` as `field:<name>`, `anything`,
// `typer:<name>`, `helper:<name>` or `read:<name>` (an uncontracted field), `fn` the nearest named function around it (`(module)` at its top).
// A typer or helper is counted wherever it's referred to: called, through a namespace or an alias,
// or handed on as a value (`xs.map(rustNameTy)`).
export function placesIn(source, file, readers = helperReaders()) {
  const ast = espree.parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const refOf = references(ast, file);
  // What a reference to another module's function is: a typer, a helper that reads a type field,
  // or neither.
  const kindOf = (key) => {
    const [at, name] = key.split(':');
    if (TYPER_MODULES.has(at)) return NOT_TYPERS.has(name) ? null : `typer:${name}`;
    if (TYPER_FNS.has(key)) return `typer:${name}`;
    return readers.has(key) ? `helper:${name}` : null;
  };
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
    const read = fieldRead(node, parent);
    if (read !== null && Object.hasOwn(UNCONTRACTED, read)) add(fn, `read:${read}`);
    if (node.type === 'MemberExpression') {
      const name = keyName(node.property, node.computed);
      if (isTypeField(name)) add(fn, `field:${name}`);
      const key = refOf(node);
      const kind = key && kindOf(key);
      if (kind) add(fn, kind);
    } else if (node.type === 'Property' && parent?.type === 'ObjectPattern') {
      const name = keyName(node.key, node.computed);
      if (isTypeField(name)) add(fn, `field:${name}`);
    } else if (node.type === 'Literal' && isTypeField(node.value) && !(parent?.type === 'MemberExpression' && parent.property === node) && !(parent?.type === 'Property' && parent.key === node)) {
      // A field named by a string: `n[k]` over `['typeEnc', …]`, `k === 'typeNameEnc'`.
      add(fn, `field:${node.value}`);
    } else if (isAnything(node) && givesType(node, parent)) {
      add(fn, 'anything');
    } else {
      const key = refOf(node);
      const kind = key && kindOf(key);
      if (kind) add(fn, kind);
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
    const rows = found.map(p => ({ ...p, ticket: ticketOf.get(key(p)) ?? ticketFor(p.kind) }));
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
