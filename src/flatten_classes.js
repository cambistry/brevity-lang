import { boundAs } from './names.js';
// Flattening: a class that provably has one live instance, private to the actor that
// builds it, becomes cells and functions of that actor. An optimisation for the
// targets that give every instance its own state (rust: an instance pool; erlang: a
// process), where a call on an instance costs a dispatch or a process hop.
//
//   Counter = (start Integer) -> *{ n *Integer = start; @bump! = (by Integer) -> … }
//   c = Counter(0)
//   @run! = () -> { c.bump!(1) }
//
// becomes, in the file actor: cells `c__start`, `c__n`; a private function `c__bump!`;
// and `bump!(1)` on `c` a call of it. Codegen sees ordinary cells and functions.
//
// AST to AST, after validation and before codegen. It flattens only what it proves:
// a form it doesn't know leaves the class unflattened. A class qualifies when
//   - it's private, plain (no supertypes, `as` clauses, class block, members of its
//     own, nested classes or types), and its body uses only its own params, cells and
//     functions, its locals, and the forms below;
//   - it's built exactly once, in a top-level cell `c = C(args)` of the actor that
//     declares it, whose init runs once per that actor;
//   - `c` is private and used only to call the class's functions with positional args:
//     its address never escapes (no reply, argument, read, subscription or `<-`).
// See notes/flatten-classes-2026-12-04.md.

// Statement and expression forms a flattened class's body may use. Any other node
// type disqualifies it.
const KNOWN = new Set([
  'Identifier', 'RefRead', 'IntLiteral', 'FloatLiteral', 'DecimalLiteral', 'StringLiteral',
  'BoolLiteral', 'NullLiteral', 'BinaryExpr', 'AsExpr', 'IfExpr', 'IfBranch',
  'Assign', 'RefDecl', 'StateAssign', 'SetStatement', 'Reply', 'ImplicitReturn',
  'Return', 'SilentTerminator', 'ExprStatement', 'WhileStatement', 'FunctionCallExpr',
  'ListLiteral', 'ListMethodExpr', 'MapLiteral', 'MapMethodExpr', 'TextMethodExpr', 'MathMethodExpr', 'InterpolatedString',
  'SizeExpr', 'IndexExpr', 'CellNotify', 'FnReplay',
]);

// Forms of the actor a call on the instance may sit in, beyond those of KNOWN.
const THROUGH = new Set(['DotCallExpr', 'Assign']);

const bare = (name) => name.replace(/^[@#]/, '');

// Every string under `node` (values only), with the path of keys to it.
function strings(node, visit, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === 'string') visit(v, k, node);
    else strings(v, visit, seen);
  }
}

const mentions = (name) => {
  const re = new RegExp(`(^|[^A-Za-z0-9_])${name.replace(/[^A-Za-z0-9_]/g, '\\$&')}([^A-Za-z0-9_!]|$)`);
  return (s) => re.test(s);
};

// The constructions of `cls` at the top of `body`: a statement of `type` writing a
// cell from `Class(args)`.
function construction(body, is, cls) {
  return (body || []).filter(s => is(s) && s.value?.type === 'FunctionCallExpr'
    && s.value.callee?.type === 'Identifier' && s.value.callee.name === cls.name);
}

// Why `cls` can't be flattened into `parent`, or null when it can. `plan` collects
// what the rewrite needs.
function refusal(ast, cls, parent, plan) {
  if (!cls.name || /^[@#]/.test(cls.name) || cls.name.includes(':')) return 'not a private named class';
  for (const k of ['publishedAs', 'singletonOf', 'membersOf', 'membersClass', 'overloadMode', 'implicitBlock', 'fileClass'])
    if (cls[k] !== undefined) return `has ${k}`;
  if (cls.supertypes?.length || cls.asClauses?.length) return 'has supertypes or as clauses';
  for (const k of Object.keys(cls))
    if (!['type', 'name', 'params', 'functions', 'stateVarDecls', 'initBody', 'initParams', 'constructorBody', 'asClauses', 'supertypes', 'enclosing', 'loc'].includes(k))
      return `has ${k}`;
  const params = cls.params || [];
  if (JSON.stringify(params) !== JSON.stringify(cls.initParams || [])) return 'params differ from initParams';
  if (params.some(p => !p.positional || p.default !== undefined || /^[@#*]/.test(p.name))) return 'a param is not plain positional';
  if ((ast.types || []).some(t => t.ownerClass === cls.name)) return 'declares types';

  // Its one construction: `c = C(args)` at the top of the parent's init.
  const inits = construction(parent.initBody, s => s?.type === 'StateAssign', cls);
  const ctors = construction(parent.constructorBody, s => s?.type === 'Assign', cls);
  if (inits.length !== 1 || ctors.length > 1) return 'not built once at the top of its actor';
  const cell = inits[0].name;
  if (ctors.length && ctors[0].name !== cell) return 'built into two cells';
  if (/^[@#]/.test(cell) || inits[0].isRef) return 'its cell is public or a ref';
  const decl = (parent.stateVarDecls || []).find(d => d.name === cell);
  if (!decl || decl.isRef || Object.keys(decl).some(k => !['name', 'isRef', 'typeNameEnc', 'typeName', 'loc'].includes(k))) return 'its cell is not plain';
  for (const st of [inits[0], ...ctors]) {
    const args = st.value.args;
    if (args.length !== params.length || args.some(a => !a || a.type === 'NamedArgsBag' || a.type === 'KeepArg')) return 'not built with one positional arg per param';
  }

  // Members and their new names: cells (params among them) and functions, which may share
  // a name (`d` and `@d = -> d`).
  const fns = (cls.functions || []).filter(f => !/^set[.@]/.test(f.name));
  const members = new Map();
  for (const n of [...params.map(p => p.name), ...(cls.stateVarDecls || []).map(d => d.name)]) {
    if ([...members.keys()].some(m => bare(m) === bare(n))) return `two cells named ${bare(n)}`;
    members.set(n, `${cell}__${bare(n)}`);
  }
  const fnNames = new Map();
  for (const f of fns) {
    const n = bare(f.name);
    if (fnNames.has(n)) return `two functions named ${n}`;
    fnNames.set(n, [...members.keys()].some(m => bare(m) === n) ? `${cell}__fn__${n}` : `${cell}__${n}`);
  }
  for (const d of cls.stateVarDecls || [])
    if (d.name.startsWith('#') || Object.keys(d).some(k => !['name', 'isRef', 'typeNameEnc', 'typeName', 'loc'].includes(k))) return 'a cell is not plain';
  for (const f of fns)
    if (Object.keys(f).some(k => !['type', 'name', 'params', 'body', 'declaredReturnEnc', 'cellGetter', 'loc'].includes(k)) || !Array.isArray(f.body)) return `function ${f.name} is not plain`;

  // The parent's names, and every name in it: a new name mustn't meet one.
  const taken = new Set();
  strings(parent, (s) => taken.add(s));
  for (const n of [...members.values(), ...fnNames.values()]) if (taken.has(n)) return `${n} is taken`;
  const parentNames = new Set([...(parent.stateVarDecls || []).map(d => bare(d.name)), ...(parent.functions || []).map(f => bare(f.name)), ...(parent.params || []).map(p => p.name)]);

  // The class's body: known forms; its names are members, or locals that meet no name of
  // the class or the actor.
  const walkBody = (nodes, locals, inInit) => {
    for (const node of nodes) {
      const why = walk(node, locals, inInit);
      if (why) return why;
    }
    return null;
  };
  const walk = (node, locals, inInit) => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) return walkBody(node, locals, inInit);
    if (node.type != null && !KNOWN.has(node.type)) return `uses ${node.type}`;
    // A public cell's notice to its subscribers: an instance no one can address has none.
    if (node.type === 'CellNotify') return members.has('@' + node.cell) ? null : `notifies ${node.cell}`;
    if (node.type === 'FunctionCallExpr') {
      if (!(node.callee?.type === 'Identifier' && fnNames.has(bare(node.callee.name)) && Object.keys(node.callee).every(k => k === 'type' || k === 'name' || k === 'loc'))) return 'calls a function not its own';
      if (Object.keys(node).some(k => !['type', 'callee', 'args', 'resultTypeEnc', 'loc'].includes(k))) return "calls in a form it doesn't know";
      return walkBody(node.args, locals, inInit);
    }
    const declares = !inInit && (node.type === 'Assign' || node.type === 'RefDecl');
    if (declares) {
      if (members.has(node.name) || fnNames.has(node.name) || parentNames.has(node.name)) return `local ${node.name} meets a name`;
      locals.add(node.name);
    }
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string') {
        // A name: of a node, or of a reply field (`{ name, positional, expr? }`).
        const field = node.type == null && 'positional' in node;
        if (k === 'name' && (node.type != null || field)) {
          // A labelled field's name is its label.
          if (field && node.expr) continue;
          if (field && !node.positional && members.has(v)) return 'a named reply field names a member';
          if (members.has(v)) { if (locals.has(v)) return `local ${v} shadows a member`; continue; }
          if (!locals.has(v)) return `reads ${v}, not its own`;
          continue;
        }
        if (k === 'value' && /Literal$/.test(node.type ?? '')) continue;
        if (members.has(v) || fnNames.has(v) || v === cls.name) return `names ${v} in ${node.type ?? ''}.${k}`;
        continue;
      }
      const why = walk(v, locals, inInit);
      if (why) return why;
    }
    return null;
  };
  for (const body of [cls.initBody, cls.constructorBody]) {
    const why = walkBody(body || [], new Set(), true);
    if (why) return why;
  }
  for (const f of fns) {
    const locals = new Set(f.params.map(p => p.name));
    for (const p of f.params) {
      if (!p.positional || members.has(p.name) || fnNames.has(p.name) || parentNames.has(p.name)) return `function ${f.name}'s param ${p.name}`;
    }
    const why = walkBody(f.body, locals, false);
    if (why) return `${f.name}: ${why}`;
  }

  // The parent uses `c` only to call the class's functions: `c.f(args)`, positional.
  const calls = [];
  const writers = new Map((parent.functions || []).map(f => [f, bare(f.name).endsWith('!')]));
  let stray = null;
  const scan = (node, fn, seen = new Set()) => {
    if (stray || !node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node === decl || node === inits[0] || node === ctors[0]) return;
    if (node.type === 'DotCallExpr' && node.object?.type === 'Identifier' && node.object.name === cell) {
      const target = fns.find(f => bare(f.name) === node.method);
      if (!target) { stray = `calls ${cell}.${node.method}`; return; }
      if (!fn) { stray = `calls ${cell}.${node.method} outside a function's own statements`; return; }
      if (node.method.endsWith('!') && !writers.get(fn)) { stray = `calls ${cell}.${node.method} from a reader`; return; }
      if (node.args.some(a => !a?.positional || a.typeName || a.name !== undefined)) { stray = `calls ${cell}.${node.method} with named args`; return; }
      if (Object.keys(node).some(k => !['type', 'object', 'method', 'args', 'to', 'op', 'resultTypeEnc', 'loc'].includes(k))) { stray = `calls ${cell}.${node.method} in a form it doesn't know`; return; }
      calls.push(node);
      for (const a of node.args) scan(a.expr, fn, seen);
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string') { if (v === cell || mentions(cell)(v) && k !== 'value') { stray = `uses ${cell} (${node.type ?? ''}.${k})`; return; } continue; }
      // A call is proved only where it runs as its function's own statement: not in a
      // lambda, a subscription or any form the pass doesn't know.
      scan(v, node.type === 'FunctionDecl' ? node : node.type != null && !KNOWN.has(node.type) && !THROUGH.has(node.type) ? null : fn, seen);
    }
  };
  for (const f of parent.functions || []) scan(f, f);
  for (const k of Object.keys(parent)) if (k !== 'functions' && k !== 'name' && k !== 'enclosing') scan(parent[k], null);
  if (stray) return stray;
  // Nothing else in the program names the class, or its cell.
  const isClass = mentions(cls.name);
  const elsewhere = [];
  for (const a of ast.actors) {
    if (a === cls) continue;
    strings(a, (s, k, node) => {
      // The cell's own bind and declaration, which the rewrite replaces, name it as their type.
      if (node === inits[0].value.callee || node === ctors[0]?.value.callee || node === ctors[0] || node === decl) return;
      if (isClass(s) || (a !== parent && s === cell)) elsewhere.push(`${a.name ?? 'file'}.${k}`);
    });
  }
  for (const k of Object.keys(ast)) if (k !== 'actors') strings(ast[k], (s) => { if (isClass(s)) elsewhere.push(k); });
  if (elsewhere.length) return `named elsewhere (${elsewhere[0]})`;

  Object.assign(plan, { cell, decl, init: inits[0], ctor: ctors[0], members, fnNames, fns, calls });
  return null;
}

// The names in `node` renamed by `members`, in place.
function rename(node, members, fnNames, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  if (node.type === 'FunctionCallExpr') {
    node.callee.name = fnNames.get(bare(node.callee.name));
    rename(node.args, members, fnNames, seen);
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === 'string') {
      if (k === 'name' && members.has(v) && (node.type != null || (node.positional && !node.expr))) node[k] = members.get(v);
      continue;
    }
    rename(v, members, fnNames, seen);
  }
}

// `body` without its cells' notices to subscribers (CellNotify), in place.
function dropNotices(node, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    for (let i = node.length - 1; i >= 0; i--) if (node[i]?.type === 'ExprStatement' && node[i].expr?.type === 'CellNotify') node.splice(i, 1);
  }
  for (const v of Object.values(node)) dropNotices(v, seen);
}

function flatten(ast, cls, parent, { cell, decl, init, ctor, members, fnNames, fns, calls }) {
  const params = cls.params || [];
  const name = (n) => members.get(n);
  for (const body of [cls.initBody, cls.constructorBody, ...fns.map(f => f.body)]) dropNotices(body);
  rename(cls.initBody, members, fnNames);
  rename(cls.constructorBody, members, fnNames);
  for (const f of fns) rename(f.body, members, fnNames);

  const at = parent.stateVarDecls.indexOf(decl);
  parent.stateVarDecls.splice(at, 1,
    ...params.map(p => ({ name: name(p.name), isRef: false, typeNameEnc: p.typeEnc })),
    ...(cls.stateVarDecls || []).map(d => ({ ...d, name: name(d.name) })));
  const splice = (body, st, made) => body.splice(body.indexOf(st), 1, ...made);
  splice(parent.initBody, init, [
    ...params.map((p, i) => ({ type: 'StateAssign', name: name(p.name), value: init.value.args[i] })),
    ...(cls.initBody || []),
  ]);
  if (ctor) splice(parent.constructorBody, ctor, [
    ...params.map((p, i) => boundAs({ type: 'Assign', declared: true, name: name(p.name), value: ctor.value.args[i], typeNameEnc: p.typeEnc }, p.typeEnc)),
    ...(cls.constructorBody || []),
  ]);
  for (const f of fns) parent.functions.push({ ...f, name: fnNames.get(bare(f.name)) });
  for (const call of calls) {
    const { method, args, resultTypeEnc } = call;
    for (const k of Object.keys(call)) delete call[k];
    Object.assign(call, { type: 'FunctionCallExpr', callee: { type: 'Identifier', name: fnNames.get(method) }, args: args.map(a => a.expr), ...(resultTypeEnc !== undefined && { resultTypeEnc }) });
  }
  ast.actors.splice(ast.actors.indexOf(cls), 1);
}

// Flatten every class that qualifies, innermost first. Returns what it decided, per class:
// `{ name, flattened, why }`.
export function flattenClasses(ast) {
  const decided = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const cls of ast.actors) {
      if (!cls.name || decided.some(d => d.flattened && d.name === cls.name)) continue;
      // Innermost first: a class holding another class waits until it's flattened.
      if (ast.actors.some(a => a !== cls && a.enclosing === cls.name)) continue;
      const parent = ast.actors.find(a => (a.name ?? null) === (cls.enclosing ?? null));
      if (!parent || parent === cls) continue;
      const plan = {};
      const why = refusal(ast, cls, parent, plan);
      const seen = decided.find(d => d.name === cls.name);
      if (why) { if (!seen) decided.push({ name: cls.name, flattened: false, why }); else seen.why = why; continue; }
      flatten(ast, cls, parent, plan);
      if (seen) Object.assign(seen, { flattened: true, why: null }); else decided.push({ name: cls.name, flattened: true, why: null });
      changed = true;
      break;
    }
  }
  return decided;
}
