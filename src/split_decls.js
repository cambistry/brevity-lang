// A name declared without a value, assigned after:
//
//   x Integer               p Point                 z Text
//   x = 42                  p = x: 1, y: 2          if (c) { z = "a" } else { z = "b" }
//
// is the one-line form at its assignment, `x Integer = 42`, checked as that is: its value
// against its type. It's assigned on every path before any read: in the block it's declared
// in, or as the last statement of each branch of an `if` there, which makes the `if` its value
// (`z Text = if (c) "a" else "b"`). A read before the assignment, or one on only some paths, is
// refused. An assignment after it is a rebind, held to the name's type as the one-line form's
// is. A file is an actor scope: the same rule (notes/split-declarations-2026-12-17.md).

// A bind with its type written (`x Integer = 42`): an Assign `declared`, its type `typeName` as written
// (encoded later, as the one-line form's is).
const isTyped = (s) => s?.type === 'Assign' && s.declared === true;
const isUntyped = (s) => s?.type === 'Assign' && !s.declared;

// A node's line, or its first part's that has one.
const lineOf = (node) => {
  if (!node || typeof node !== 'object') return null;
  if (node.loc?.line) return node.loc.line;
  for (const [k, v] of Object.entries(node)) { const at = k !== 'loc' && lineOf(v); if (at) return at; }
  return null;
};
const line = (node) => (lineOf(node) ? ` (line ${lineOf(node)})` : '');

// Whether a function binds `name` itself (a param, or a statement of its body), so that
// what it reads or assigns of that name is its own.
const bindsOwn = (fn, name) => (fn.params || []).some(p => p.name === name)
  || (Array.isArray(fn.body) && fn.body.some(s => (['BareTypeDecl', 'RefDecl'].includes(s?.type) || isTyped(s)) && s.name === name));

// The first node under `node` that reads `name`, or assigns it, by `test`.
function find(node, name, test) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const x of node) { const hit = find(x, name, test); if (hit) return hit; }
    return null;
  }
  if (node.type === 'Function' && bindsOwn(node, name)) return null;
  if (test(node)) return node;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'loc' || !v || typeof v !== 'object') continue;
    const hit = find(v, name, test);
    if (hit) return hit;
  }
  return null;
}

const readOf = (node, name) => find(node, name, (n) => ((n.type === 'Identifier' || n.type === 'RefRead') && n.name === name)
  // A reply's bare field (`return :z`, `return x, z`) reads its local.
  || (n.type === 'Reply' && (n.fields || []).some(f => f.name === name && !f.expr)));
const assignOf = (node, name) => find(node, name, (n) => isUntyped(n) && n.name === name);

const asTyped = (assign, typeName) => ({ ...assign, declared: true, typeName });

// An `if` whose every branch ends assigning `name`, as the `if` whose branches end in those
// values; null when a path doesn't.
function assignedIn(ifExpr, name) {
  if (ifExpr?.type !== 'IfExpr' || !ifExpr.else || readOf(ifExpr.cond, name)) return null;
  const branch = (b) => {
    if (b?.type === 'IfExpr') return assignedIn(b, name);
    if (b?.type !== 'IfBranch' || !Array.isArray(b.body) || !b.body.length) return null;
    const last = b.body[b.body.length - 1];
    const before = b.body.slice(0, -1);
    if (readOf(before, name) || assignOf(before, name)) return null;
    if (isUntyped(last) && last.name === name && !readOf(last.value, name)) {
      return { ...b, body: [...before, { type: 'ImplicitReturn', expr: last.value, typeName: null, ...(last.loc && { loc: last.loc }) }] };
    }
    const inner = (last.type === 'ImplicitReturn' || last.type === 'ExprStatement') && assignedIn(last.expr, name);
    return inner ? { ...b, body: [...before, { ...last, expr: inner }] } : null;
  };
  const then = branch(ifExpr.then);
  const otherwise = then && branch(ifExpr.else);
  return otherwise ? { ...ifExpr, then, else: otherwise } : null;
}

// The declaration at `list[i]` settled at its assignment; whether it's gone from the list.
function settleDecl(list, i) {
  const decl = list[i];
  const { name } = decl;
  let assigned = false;
  // Once assigned, what follows is as after the one-line form: a later assignment a rebind.
  for (let j = i + 1; j < list.length && !assigned; j++) {
    const s = list[j];
    // Declared again, or bound typed: its type is checked against that one's (src/validate.js).
    if ((s?.type === 'BareTypeDecl' || isTyped(s)) && s.name === name) return false;
    if (isUntyped(s) && s.name === name) {
      if (readOf(s.value, name)) throw new Error(`'${name}' is read before it's assigned${line(s)}: a name declared without a value is assigned before any read`);
      list[j] = asTyped(s, decl.typeName);
      assigned = true;
      continue;
    }
    // A destructure binding it: its slot takes the type, `x Integer, y = two()`.
    const slot = ['DestructureAssign', 'ListDestructure'].includes(s?.type) && (s.pattern || []).find(p => p?.name === name && !p.discard);
    if (slot) {
      if (slot.type) return false;
      if (readOf(s.source, name)) throw new Error(`'${name}' is read before it's assigned${line(s.source)}: a name declared without a value is assigned before any read`);
      slot.type = decl.typeName;
      assigned = true;
      continue;
    }
    const ifExpr = s?.type === 'ImplicitReturn' || s?.type === 'ExprStatement' ? s.expr : null;
    const value = assignedIn(ifExpr, name);
    if (value) {
      list[j] = { type: 'Assign', name, declared: true, typeName: decl.typeName, value, ...(s.loc && { loc: s.loc }) };
      assigned = true;
      continue;
    }
    const read = readOf(s, name);
    const assign = assignOf(s, name);
    // A read in a branch that assigns it first is still a read on a path that doesn't.
    if (assign && (!read || readFollows(s, name))) {
      throw new Error(`'${name}' isn't assigned on every path${line(assign)}: a name declared without a value is assigned in the block it's declared in, or as the last statement of each branch of an if there`);
    }
    if (read) throw new Error(`'${name}' is read before it's assigned${line(read) || line(s)}: a name declared without a value is assigned before any read`);
  }
  if (assigned) list.splice(i, 1);
  return assigned;
}

// The names a statement binds.
const bindsOf = (s) => {
  if (['Assign', 'BareTypeDecl', 'RefDecl'].includes(s?.type) && typeof s.name === 'string') return [s.name];
  if (s?.type === 'DestructureAssign' || s?.type === 'ListDestructure') return (s.pattern || []).filter(p => p?.name && !p.discard).map(p => p.name);
  return [];
};

// A statement list, `scope` the names bound around it: a declaration of a name bound already
// is that name's type, not a split declaration.
function settleList(list, scope) {
  const bound = new Set(scope);
  for (let i = 0; i < list.length; i++) {
    if (list[i]?.type === 'BareTypeDecl' && !bound.has(list[i].name) && settleDecl(list, i)) { i--; continue; }
    for (const n of bindsOf(list[i])) bound.add(n);
  }
  for (const s of list) walk(s, bound);
}

function walk(node, scope) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    if (node.some(s => s && typeof s === 'object' && typeof s.type === 'string')) settleList(node, scope);
    else node.forEach(x => walk(x, scope));
    return;
  }
  const inner = Array.isArray(node.params) ? new Set([...scope, ...node.params.map(p => p?.name).filter(Boolean)]) : scope;
  for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v, inner);
}

// Whether a node's first mention of `name`, in order, is its assignment.
function readFollows(node, name) {
  const order = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Function' && bindsOwn(n, name)) return;
    if (isUntyped(n) && n.name === name) { walk(n.value); order.push('assign'); return; }
    if ((n.type === 'Identifier' || n.type === 'RefRead') && n.name === name) order.push('read');
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(node);
  return order[0] === 'assign';
}

// A file's `x Integer`, then `x = 42`: its typed binding, `x Integer = 42`. The file holds
// each as a bind (the declaration's `declared`, of no value) and a state assign, and declares its
// cell once for each: the assignment's goes, the declaration's type the cell's.
function settleFile(actor) {
  const body = actor.constructorBody || [];
  for (let i = 0; i < body.length; i++) {
    const decl = body[i];
    if (!isTyped(decl) || decl.value !== null || !decl.typeName) continue;
    const { name } = decl;
    const at = body.findIndex((s, j) => j > i && s?.type === 'Assign' && s.name === name);
    // A destructure binding it (\`n, t = pair()\`): its assignment, its slot taking the type, as in
    // a body (settleDecl).
    const dAt = body.findIndex((s, j) => j > i && ['DestructureAssign', 'ListDestructure'].includes(s?.type) && (s.pattern || []).some(p => p?.name === name && !p.discard));
    // Both branches of an \`if\` assigning it, as each one's last statement: the \`if\` its value, as in
    // a body (\`z Text = if (c) "a" else "b"\`).
    const ifAt = body.findIndex((s, j) => j > i && s?.type === 'ExprStatement' && s.expr?.type === 'IfExpr' && assignedIn(s.expr, name));
    if (ifAt >= 0 && (at < 0 || ifAt < at) && (dAt < 0 || ifAt < dAt)) {
      const read = readOf(body.slice(i + 1, ifAt), name);
      if (read) throw new Error(`'${name}' is read before it's assigned${line(read)}: a name declared without a value is assigned before any read`);
      const stmt = body[ifAt];
      const value = assignedIn(stmt.expr, name);
      body[ifAt] = { type: 'Assign', name, declared: true, typeName: decl.typeName, value, ...(stmt.loc && { loc: stmt.loc }) };
      body.splice(i--, 1);
      const init = actor.initBody || [];
      const empty = init.findIndex(st => st?.type === 'StateAssign' && st.name === name && st.value === null);
      const atInit = init.findIndex(st => st === stmt || (st?.type === 'ExprStatement' && st.expr === stmt.expr));
      if (atInit >= 0 && empty >= 0) {
        init[atInit] = { ...init[empty], value };
        init.splice(empty, 1);
      }
      continue;
    }
    if (dAt >= 0 && (at < 0 || dAt < at)) {
      const read = readOf(body.slice(i + 1, dAt), name) ?? readOf(body[dAt].source, name);
      if (read) throw new Error(`'${name}' is read before it's assigned${line(read)}: a name declared without a value is assigned before any read`);
      const slot = body[dAt].pattern.find(p => p?.name === name && !p.discard);
      if (!slot.type) slot.type = decl.typeName;
      // The destructure declares its cell: the declaration goes, with the empty value it gave.
      body.splice(i--, 1);
      const init = actor.initBody || [];
      const empty = init.findIndex(st => st?.type === 'StateAssign' && st.name === name && st.value === null);
      if (empty >= 0) init.splice(empty, 1);
      const decls = actor.stateVarDecls || [];
      const d = decls.findIndex(v => v.name === name);
      if (d >= 0) decls.splice(d, 1);
      continue;
    }
    if (at < 0) {
      // Never assigned: read by the file's lines after it or by any function not binding it.
      const own = (fn) => (fn.params || []).some(p => p.name === name) || bindsOwn({ body: fn.body }, name);
      const read = readOf(body.slice(i + 1), name) ?? readOf((actor.functions || []).filter(fn => !own(fn)).map(fn => fn.body ?? fn.expr), name);
      if (read) throw new Error(`'${name}' is read before it's assigned${line(read)}: a name declared without a value is assigned before any read`);
      continue;
    }
    const between = body.slice(i + 1, at);
    const read = readOf(between, name);
    if (read) throw new Error(`'${name}' is read before it's assigned${line(read)}: a name declared without a value is assigned before any read`);
    const assign = body[at];
    if (assign.declared) continue;
    if (readOf(assign.value, name)) throw new Error(`'${name}' is read before it's assigned${line(assign)}: a name declared without a value is assigned before any read`);
    body[at] = asTyped(assign, decl.typeName);
    body.splice(i--, 1);
    const init = actor.initBody || [];
    const empty = init.findIndex(s => s?.type === 'StateAssign' && s.name === name && s.value === null);
    if (empty >= 0) init.splice(empty, 1);
    // The cell is declared once, of the declaration's type: the assignment's own goes.
    const decls = actor.stateVarDecls || [];
    const own = decls.filter(v => v.name === name);
    if (own.length > 1) decls.splice(decls.indexOf(own[1]), 1);
  }
}

export function settleSplitDecls(program) {
  for (const actor of program.actors || []) {
    settleFile(actor);
    for (const part of [actor.functions, actor.constructorBody]) walk(part || [], new Set());
  }
}
