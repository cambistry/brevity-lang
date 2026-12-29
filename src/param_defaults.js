// Param defaults (see notes/param-default-expressions-2026-11-10.md).
//
// A default is a literal or any expression. It runs in the callee, after
// every supplied arg is bound, and may name any param. Defaults that name
// other params run after them; a cycle is a compile error.

import { inferType } from './type_infer.js';

const LITERALS = new Set([
  'IntLiteral', 'DecimalLiteral', 'FloatLiteral', 'StringLiteral', 'BoolLiteral', 'NullLiteral',
]);

export function isLiteralDefault(node) {
  if (!node) return false;
  if (LITERALS.has(node.type)) return true;
  return node.type === 'ObjectLiteral' && (node.args?.length ?? 0) === 0;
}

// The names an expression mentions. Over-approximate: any node with a
// `name` that reads a value counts.
const NAME_NODES = new Set(['Identifier', 'RefRead', 'RefArg', 'FnRef']);
function namesIn(node, out = new Set()) {
  if (Array.isArray(node)) { for (const n of node) namesIn(n, out); return out; }
  if (!node || typeof node !== 'object') return out;
  if (NAME_NODES.has(node.type) && typeof node.name === 'string') out.add(node.name);
  for (const v of Object.values(node)) if (v && typeof v === 'object') namesIn(v, out);
  return out;
}

// The params in binding order: those without an expression default first, in
// source order; then those with one, each after the params its default names.
// `checkDefaultOrder` has refused a cycle: one met here is the front end's miss.
export function orderParamsForDefaults(params) {
  return paramOrder(params, (msg) => { throw new Error(`internal: ${msg}`); });
}

// A params list whose defaults name each other in a cycle, or a default naming its own
// param, is refused: once, in the front end (src/validate.js).
export function checkDefaultOrder(params) {
  paramOrder(params, (msg) => { throw new Error(msg); });
}

function paramOrder(params, refuse) {
  const isLate = p => p.defaultValue && !isLiteralDefault(p.defaultValue);
  const early = params.filter(p => !isLate(p));
  const late = params.filter(isLate);
  if (late.length === 0) return params;
  const lateByName = new Map(late.map(p => [p.name, p]));
  const ordered = [];
  const state = new Map(); // name → 'visiting' | 'done'
  const visit = (p, path) => {
    const s = state.get(p.name);
    if (s === 'done') return;
    if (s === 'visiting') {
      const cycle = [...path.slice(path.indexOf(p.name)), p.name];
      refuse(`Param defaults form a cycle: ${cycle.join(' → ')}`);
    }
    state.set(p.name, 'visiting');
    for (const n of namesIn(p.defaultValue)) {
      const dep = lateByName.get(n);
      if (dep && dep !== p) visit(dep, [...path, p.name]);
      else if (dep === p) refuse(`Param '${p.name}' default names itself`);
    }
    state.set(p.name, 'done');
    ordered.push(p);
  };
  for (const p of late) visit(p, []);
  return [...early, ...ordered];
}

// An untyped param whose default isn't a literal (`(a Integer, b = a + 1)`) takes the
// default's type, as an untyped bind takes its value's: inferred from the actor's
// cells and the list's other params, a default naming another such param after it.
// One whose type can't be inferred needs it written.
export function typeParamsFromDefaults(ast) {
  const known = (t) => t !== undefined && t !== null && t !== 'Anything';
  for (const actor of ast.actors || []) {
    const cells = new Map();
    for (const d of actor.stateVarDecls || []) if (typeof d?.name === 'string' && known(d.typeNameEnc)) cells.set(d.name, d.typeNameEnc);
    const lists = [actor.params, actor.initParams, ...(actor.functions || []).map(f => f.params)].filter(Array.isArray);
    for (const list of lists) {
      for (let pass = 0; pass < list.length; pass++) {
        const env = new Map(cells);
        for (const p of list) if (p?.name && !p.typeFromDefault && known(p.typeEnc)) env.set(p.name, p.typeEnc);
        let typed = false;
        for (const p of list.filter(q => q?.typeFromDefault)) {
          const t = inferType(p.defaultValue, env);
          if (!known(t)) continue;
          p.typeEnc = t;
          delete p.typeFromDefault;
          env.set(p.name, t);
          typed = true;
        }
        if (!typed) break;
      }
      const left = list.find(p => p?.typeFromDefault);
      if (left) throw new Error(`Param '${left.name}': its default's type can't be inferred — write '${left.name} Type = …'`);
    }
  }
}
