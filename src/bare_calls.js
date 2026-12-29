// Parens are optional on a call with no arguments (notes/zero-arity-calls-2026-11-06.md).
// A bare name of one of the actor's functions, or of a local bound to a function
// literal, is a call: `get`, `@get`, `bump!`. The function itself is `&get`, so
// `get as Function` is an error naming it. A name the function declares (a
// param, a local, a loop variable) is that local, as before.

import { buildActorMap, resolveSuperclassChain } from './subclass.js';
import { classNameOf } from './codegen/enc_names.js';
import { ownCallType } from './call_types.js';
import { isFn, fnSignature, show, intern, translate, unionOf } from './type_enc.js';
import { receiverClassesBy } from './receiver_classes.js';
import { typed, collapse } from './typing.js';
import { encodeTypeText } from './parser_types.js';
import { declaredBind } from './ast.js';
import { point } from './names.js';

const DECLS = new Set(['Assign', 'RefDecl', 'StateAssign']);

// Every name a function declares, anywhere in its body. Shadowing is checked
// against all of them at once: a function name reused as a local is that local.
function declaredNames(fn) {
  const names = new Set();
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (DECLS.has(n.type) && typeof n.name === 'string') names.add(n.name);
    for (const p of Array.isArray(n.params) ? n.params : []) if (p?.name) names.add(p.name);
    for (const p of Array.isArray(n.pattern) ? n.pattern : []) if (p?.name) names.add(p.name);
    if (typeof n.variable === 'string') names.add(n.variable);
    if (typeof n.var === 'string') names.add(n.var);
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
  };
  walk(fn);
  return names;
}

// Locals bound directly to a function literal, with the literal.
function functionLocals(fn) {
  const out = new Map();
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Assign' && typeof n.name === 'string' && n.value?.type === 'Function') out.set(n.name, n.value);
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
  };
  walk(fn.body);
  return out;
}

const required = (params = []) => params.filter(p => !p.rest && p.default === undefined && p.defaultValue === undefined && !p.optional);

// A function's name given \`as Function\` is refused, naming \`&name\`: before the passes that lower
// \`as\`, so while no name is resolved yet, by spelling. The calls themselves wait for the bindings.
export const refuseFunctionAs = (ast) => lowerBareCalls(ast, { refuseOnly: true });

export function lowerBareCalls(ast, { refuseOnly = false } = {}) {
  const classes = buildActorMap(ast);
  for (const actor of ast.actors || []) {
    const { inheritedFunctions = [] } = actor.name ? resolveSuperclassChain(classes, actor) : {};
    const byName = new Map();
    for (const f of [...inheritedFunctions, ...(actor.functions || [])]) {
      if (f?.type !== 'FunctionDecl' || typeof f.name !== 'string' || f.actorDef) continue;
      if (!byName.has(f.name)) byName.set(f.name, []);
      byName.get(f.name).push(f);
    }
    const cells = new Set((actor.stateVarDecls || []).map(d => d.name));
    for (const p of actor.initParams || []) if (p?.name) cells.add(p.name);

    // Each function's body, and the file's own statements: its bindings, its top-level
    // statements and its subscriptions' handlers.
    const bodies = (actor.functions || []).filter(fn => fn?.type === 'FunctionDecl' && Array.isArray(fn.body));
    const top = [actor.initBody, actor.constructorBody].filter(Array.isArray);
    if (top.length) bodies.push({ body: top, params: [] });
    for (const fn of bodies) {
      const declared = declaredNames(fn);
      const lambdas = functionLocals(fn);
      // What a bare `name` means here: a call (zero required params), an error,
      // or nothing to do.
      // An overload's clauses, the empty one's none, take no call of no args by name alone.
      const resolve = (name, node) => {
        // A name resolved (src/names.js) is what its binding is: a function, its call; a param, a
        // local value or a cell, a read.
        const d = node?.binding?.decl;
        if (node?.binding) {
          if (d?.type === 'Assign' && d.value?.type === 'Function') return d.value.emptyOverload ? { overload: true } : { params: d.value.params ?? [] };
          if (d?.type !== 'FunctionDecl' || !byName.has(d.name)) return null;
          name = d.name;
        } else if (lambdas.has(name)) {
          const fn = lambdas.get(name);
          return fn.emptyOverload ? { overload: true } : { params: fn.params ?? [] };
        }
        if (!node?.binding && (declared.has(name) || cells.has(name))) return null;
        const decls = byName.get(name);
        if (!decls) return null;
        const zero = decls.find(d => !d.emptyOverload && required(d.params).length === 0);
        if (!zero && decls.some(d => d.emptyOverload)) return { overload: true };
        return { params: zero ? [] : decls[0].params ?? [] };
      };
      const asCall = (name, node) => {
        if (node?.attestedAsEnc === 'Function') {
          throw new Error(`'${name} as Function' — the function itself is '&${name}'`);
        }
        if (refuseOnly) return null;
        const target = resolve(name, node);
        if (!target) return null;
        if (target.overload) {
          throw new Error(`'${name}' is an overload, which takes no call by its name alone: call it '${name}(…)', or use &${name} for the function itself`);
        }
        if (required(target.params).length > 0) {
          throw new Error(`'${name}' takes arguments — call it '${name}(…)', or use &${name} for the function itself`);
        }
        const callee = { type: 'Identifier', name };
        point(callee, node?.binding);
        const call = { type: 'FunctionCallExpr', callee, args: [], bareCall: true };
        if (node?.attestedAsEnc !== undefined) call.attestedAsEnc = node.attestedAsEnc;
        return call;
      };
      const visit = (node) => {
        if (!node || typeof node !== 'object') return node;
        if (Array.isArray(node)) {
          for (let i = 0; i < node.length; i++) {
            const s = node[i];
            const bare = s?.type === 'ImplicitReturn' && s.expr?.type === 'Identifier';
            node[i] = visit(s);
            // A bare name read as a tail mid-body is a call statement: `bump!`.
            if (bare && i < node.length - 1 && s.expr.type === 'FunctionCallExpr') node[i] = { type: 'ExprStatement', expr: s.expr };
          }
          return node;
        }
        // An arg typed where it's passed (\`Tuple(fn: f as Function)\`) carries its type.
        if (node.expr?.type === 'Identifier' && (node.typeEnc === 'Function' || isFn(node.typeEnc)) && resolve(node.expr.name, node.expr)) {
          throw new Error(`'${node.expr.name} as ${show(node.typeEnc)}' — the function itself is '&${node.expr.name}'`);
        }
        // A name read at a class block's level (src/singleton_classes.js) is its cell.
        if (node.type === 'Identifier') return node.viaClass || node.outerBase ? node : asCall(node.name, node) ?? node;
        if ((node.type === 'Reply' || node.type === 'Return') && Array.isArray(node.fields)) {
          for (const f of node.fields) {
            if (f?.positional && f.name && !f.expr && !f.spread) {
              const call = asCall(f.name, f.type === 'Function' ? Object.defineProperty({ attestedAs: 'Function' }, 'binding', { value: f.binding }) : f);
              if (call) { f.expr = call; delete f.name; }
            } else if (f?.sigil && !f.ref) {
              const call = asCall(f.sigil, f);
              if (call) { f.key = f.sigil; f.value = call; delete f.sigil; }
            }
          }
        }
        for (const [k, v] of Object.entries(node)) {
          if (!v || typeof v !== 'object') continue;
          // A callee is already called. A subscription names the function it
          // subscribes to: `#count.subscribe (v) -> { … }`.
          if (k === 'callee' && v.type === 'Identifier') continue;
          // A reference's read of its function (\`&g\`, src/names.js) is the function itself.
          if (k === 'read' && node.type === 'FnRef') continue;
          if (k === 'target' && node.type === 'SubscribeCall' && v.type === 'Identifier') continue;
          node[k] = visit(v);
        }
        return node;
      };
      visit(fn.body);
      if (!refuseOnly) statementTails(fn.body);
    }
  }
}

// Bodies whose value nothing takes end in a write as a statement, not a value: each branch
// of an `if` held as a statement (a top-level `if printing { print!(…) } else { start! }`,
// down its `else if`s), and a subscription's handler (`sub c.a, (v) -> { bump! }`). A value
// read there stays a tail, discarded as before.
const writes = (e) => (e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && e.callee.name.endsWith('!'))
  || (e?.type === 'DotCallExpr' && typeof e.method === 'string' && e.method.endsWith('!'));
const asStatement = (body) => {
  const last = Array.isArray(body) ? body[body.length - 1] : null;
  if (last?.type === 'ImplicitReturn' && writes(last.expr)) body[body.length - 1] = { type: 'ExprStatement', expr: last.expr };
};
function statementTails(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(statementTails); return; }
  if (node.type === 'ExprStatement' && node.expr?.type === 'IfExpr') {
    for (let b = node.expr; b; b = b.else?.type === 'IfExpr' ? b.else : null) {
      asStatement(b.then?.body);
      if (b.else?.type !== 'IfExpr') asStatement(b.else?.body);
    }
  }
  if (node.type === 'SubscribeCall') asStatement(node.body);
  for (const v of Object.values(node)) if (v && typeof v === 'object') statementTails(v);
}

// A bare member of something known to be an actor is a call: `C().total`,
// `c.total` for a `c = C()`, `Svc.ping` for a function in `Svc`'s doc. Members of
// anything else (a typed value, a Tuple, an unknown) stay reads, as before;
// on an actor the two are the same op.
export function lowerBareMemberCalls(ast, remotesParsed = {}) {
  const classes = new Set(ast.actors.filter(a => a.name).map(a => a.name));
  for (const actor of ast.actors) for (const f of actor.functions || []) if (f.actorDef && typeof f.name === 'string') classes.add(f.name);
  const isCtor = (n) => n?.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && classes.has(n.callee.name);
  // A class's public cell (\`@n *Integer\`) or published constructor param (\`*(@name: Text)\`), by
  // its bare name: its declared type.
  const byName = new Map(ast.actors.filter(a => a.name).map(a => [a.name, a]));
  // The classes of ours an encoded type is of (src/receiver_classes.js): a union's each, null dropped.
  const classesOf = (t) => receiverClassesBy(t, (m) => (classes.has(classNameOf(m)) ? classNameOf(m) : null));
  const memberCellType = (cls, name) => {
    const a = cls ? byName.get(cls) : undefined;
    if (!a) return undefined;
    const cell = (a.stateVarDecls || []).find(d => d.name === '@' + name);
    if (cell) return cell.typeNameEnc;
    const param = (a.initParams || []).find(p => p.accessor === name);
    if (param) return param.typeEnc;
    // Or a public function of it: its reply's type, where it has one.
    return ownCallType(a, '@' + name);
  };
  // A member of an actor of each of \`clss\`: its type in each, their union where they differ; none
  // where one has no type for it.
  const memberType = (clss, name) => {
    const ts = clss.map(c => memberCellType(c, name));
    return ts.length && ts.every(t => t !== undefined) ? (ts.every(t => t === ts[0]) ? ts[0] : intern(unionOf([...new Set(ts)]))) : undefined;
  };
  // A service's own construction (`File("…")`, `Dir("…")`): the service, whose document it answers to.
  const serviceOf = (n) => (n?.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && remotesParsed[n.callee.name] ? n.callee.name : null);
  for (const actor of ast.actors || []) {
    // The file's bindings to a service's construction, seen from all its bodies.
    const fileServices = new Map();
    for (const s of [...(actor.initBody || []), ...(actor.constructorBody || [])]) {
      if (s?.type === 'Assign' && typeof s.name === 'string' && serviceOf(s.value)) fileServices.set(s.name, serviceOf(s.value));
    }
    const bodies = (actor.functions || []).filter(fn => fn?.type === 'FunctionDecl' && Array.isArray(fn.body));
    const top = [actor.initBody, actor.constructorBody].filter(Array.isArray);
    if (top.length) bodies.push({ body: top, params: [] });
    for (const fn of bodies) {
      // Each name that holds an actor, by its classes where they're known.
      const actorLocals = new Map();
      // Those a lambda's or the class's constructor's param holds: their members typed by the class.
      const viaParams = new Set();
      const shadowed = new Set();
      const services = new Map(fileServices);
      const scan = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(scan); return; }
        if (n.type === 'Assign' && typeof n.name === 'string') {
          if (isCtor(n.value)) actorLocals.set(n.name, [n.value.callee.name]);
          else if (declaredBind(n) && classesOf(n.typeNameEnc).length) actorLocals.set(n.name, classesOf(n.typeNameEnc));
          else if (serviceOf(n.value)) services.set(n.name, serviceOf(n.value));
          else shadowed.add(n.name);
        }
        // A lambda's param typed with a class holds an actor too: \`(b Box) -> { b.n }\`.
        if (n.type === 'Function') for (const p of n.params || []) if (p?.name && classesOf(p.typeEnc).length) { actorLocals.set(p.name, classesOf(p.typeEnc)); viaParams.add(p.name); }
        for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
      };
      scan(fn.body);
      for (const p of fn.params || []) if (p?.name) { if (classesOf(p.typeEnc).length) actorLocals.set(p.name, classesOf(p.typeEnc)); else shadowed.add(p.name); }
      // So does a class's constructor param typed with one: \`Link = (peer Peer) -> *{ … peer.name }\`.
      for (const p of actor.initParams || []) if (p?.name && classesOf(p.typeEnc).length && !shadowed.has(p.name)) { actorLocals.set(p.name, classesOf(p.typeEnc)); viaParams.add(p.name); }
      const isActor = (o) => isCtor(o) ||
        (o?.type === 'Identifier' && actorLocals.has(o.name) && !shadowed.has(o.name));
      const docFunction = (o, m) => o?.type === 'Identifier' && !shadowed.has(o.name) && !actorLocals.has(o.name) &&
        (Array.isArray(remotesParsed[o.name]?.[m]) || (services.has(o.name) && Array.isArray(remotesParsed[services.get(o.name)]?.[m])));
      const visit = (node) => {
        if (!node || typeof node !== 'object') return node;
        if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) node[i] = visit(node[i]); return node; }
        for (const [k, v] of Object.entries(node)) {
          // A subscription names the member it subscribes to: `Pub.pub.subscribe …`.
          if (k === 'target' && node.type === 'SubscribeCall') continue;
          if (v && typeof v === 'object') node[k] = visit(v);
        }
        // \`&Svc.foo\`: the service's function, as a value: a lambda of its params that calls it.
        if (node.type === 'MemberFnRef') {
          const object = { type: 'Identifier', name: node.object };
          if (!docFunction(object, node.member)) throw new Error(`'&${node.object}.${node.member}': a member's function is a service's ('&Svc.foo'), and '${node.object}' has no function '${node.member}'`);
          const sigs = remotesParsed[node.object]?.[node.member] ?? remotesParsed[services.get(node.object)]?.[node.member];
          if (sigs.length !== 1) throw new Error(`'&${node.object}.${node.member}' names ${sigs.length} overloads: call it in a lambda of the args you mean`);
          // Each param of the service's type, its own types under its path.
          const path = (ast.dependencies || []).find(d => d.name === (services.get(node.object) ?? node.object))?.path;
          const typeOf = (t) => { try { return path ? translate(intern(encodeTypeText(t)), path) : intern(encodeTypeText(t)); } catch { return undefined; } };
          const params = sigs[0].params.map((p, i) => { const t = p.typeEnc ?? (p.type ? typeOf(p.type) : undefined); return { name: p.positional ? `__arg${i}` : p.name, type: p.type ?? null, ...(t !== undefined && { typeEnc: t }), positional: !!p.positional }; });
          // Each node of its type: the lambda the ref's, its args their params', its call the reply.
          const given = isFn(node.ty) ? fnSignature(node.ty).args ?? [] : [];
          const args = params.map((p, i) => ({ ...(!p.positional && { name: p.name }), expr: typed({ type: 'Identifier', name: p.name }, p.typeEnc ?? (p.positional ? given[i] : undefined)), typeName: null, positional: p.positional }));
          const reply = isFn(node.ty) ? collapse(fnSignature(node.ty).re) : undefined;
          return typed({ type: 'Function', params, body: null, expr: typed({ type: 'DotCallExpr', object, method: node.member, args }, reply), returnType: null }, node.ty);
        }
        // A call on an actor of a class of ours: its reply typed by the function's.
        if (node.type === 'DotCallExpr' && node.resultTypeEnc === undefined && node.object?.type === 'Identifier' && viaParams.has(node.object.name) && isActor(node.object)) {
          const t = memberType(actorLocals.get(node.object.name), node.method);
          if (t !== undefined) { node.resultTypeEnc = t; typed(node, t); }
        }
        if (node.type === 'DotAccessExpr' && (isActor(node.object) || docFunction(node.object, node.property))) {
          // A public cell or published param of a class of ours: the call replies its value, of its type.
          const t = node.object?.type === 'Identifier' && viaParams.has(node.object.name) ? memberType(actorLocals.get(node.object.name), node.property) : undefined;
          return typed({ ...node, type: 'DotCallExpr', method: node.property, args: [], property: undefined, ...(t !== undefined && { resultTypeEnc: t }) }, t ?? node.ty);
        }
        return node;
      };
      visit(fn.body);
    }
  }
}
