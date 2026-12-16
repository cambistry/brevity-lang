// A Tuple built in place in a slot that goes on the wire, a reply's field or a call's arg, is bound
// to a Tuple local first, and the slot reads it: its tag is then its shape, read from the value by
// name, on every target (notes/tuple-2026-12-06.md). A call isn't moved: a Tuple bind of a call
// takes its whole reply.

import { nameCounter } from './name_counters.js';

const seq = nameCounter();

export function bindTupleSlots(ast) {
  const built = (e) => e?.type === 'ObjectConstructor';
  const bind = (expr, pre) => {
    const name = `__tuple_slot${seq.next()}`;
    pre.push({ type: 'TypedAssign', name, typeNameEnc: 'Tuple', value: expr });
    return { type: 'Identifier', name };
  };
  // The calls a statement makes directly: its own expression, a bind's value, a reply's fields.
  const callsOf = (s) => {
    const out = [];
    const take = (e) => { if (e?.type === 'FunctionCallExpr' || e?.type === 'DotCallExpr') out.push(e); };
    take(s.expr);
    take(s.value);
    for (const f of s.fields || []) take(f.expr ?? f.value);
    return out;
  };
  const settle = (list) => {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s || typeof s !== 'object') continue;
      const pre = [];
      if ((s.type === 'Reply' || s.type === 'Return') && s.fields?.length) {
        for (const f of s.fields) {
          if (f.spread) continue;
          if (built(f.expr)) f.expr = bind(f.expr, pre);
          else if (built(f.value)) f.value = bind(f.value, pre);
        }
      }
      for (const call of callsOf(s)) {
        for (let j = 0; j < (call.args || []).length; j++) {
          const a = call.args[j];
          // An arg is its expression, or one held with its name and position (a send's).
          if (built(a)) call.args[j] = bind(a, pre);
          else if (built(a?.expr) && !a.type) a.expr = bind(a.expr, pre);
          else if (a?.type === 'NamedArgsBag') for (const [k, v] of Object.entries(a.fields || {})) if (built(v)) a.fields[k] = bind(v, pre);
        }
      }
      if (pre.length) { list.splice(i, 0, ...pre); i += pre.length; }
    }
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      if (node.some(s => s && typeof s === 'object' && typeof s.type === 'string' && (s.type === 'Reply' || s.type === 'Return' || s.type === 'ExprStatement' || s.type === 'Assign' || s.type === 'TypedAssign'))) settle(node);
      node.forEach(walk);
      return;
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
}
