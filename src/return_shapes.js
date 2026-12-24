// What a function can return, across all its paths. A generated doc prints this, and a
// caller's annotation is checked against it. Each alternative is a list of slots, and
// paths with the same slots merge, so one set of paths has one spelling:
//
//   if b { return 1 }; return "x"                   (Integer | Text)
//   if b { return a: 1 }; return 2, n: "x"          (a: Integer) | (Integer, n: Text)
//
// A slot whose type can't be inferred is undefined: a caller judges it unknown. `Anything`, a
// written one, absorbs the rest of its union.

import { inferType } from './type_infer.js';
import { intern, members as encMembers, unionOf, fnOf, hasRun } from './type_enc.js';
import { fnSignatureForm } from './codegen/fn_signature.js';
import { isShapeEnc, holdsTuple, typedTy, slotTy } from './shape_holds.js';
import { typedBind, untypedBind } from './ast.js';

// Each slot's type is encoded (`typeEnc`, src/type_enc.js).

// A scope's names and their encoded types, for a function read before the typer runs (the
// passes \`extract\` runs); after it, each name's \`binding\` holds its type.
function scopeTypesEnc(params, body, outer = null) {
  const env = new Map(outer ?? []);
  for (const p of params || []) {
    if (p.rest) continue;
    if (p.name && slotTy(p) !== undefined) env.set(p.name, slotTy(p));
  }
  for (const s of body || []) {
    if ((typedBind(s) || s?.type === 'BareTypeDecl' || s?.type === 'RefDecl') && typedTy(s) !== undefined) {
      env.set(s.name, typedTy(s));
    } else if (untypedBind(s)) {
      const t = inferType(s.value, env);
      if (t !== undefined) env.set(s.name, t);
    } else if (s?.type === 'DestructureAssign') {
      // A destructure's typed names: written, or a type's field's (\`t = ...d\`).
      for (const it of s.pattern || []) if (!it.discard && typeof it.name === 'string' && slotTy(it) !== undefined) env.set(it.name, slotTy(it));
    }
  }
  return env;
}

// Every return on the function's own paths, with the locals in scope at each (\`env\`).
export function returnPaths(fn) {
  const paths = [];
  const walk = (node, env) => {
    if (!node || typeof node !== 'object' || node.type === 'Function') return;
    if (Array.isArray(node)) {
      const scope = scopeTypesEnc(null, node, env);
      node.forEach(n => walk(n, scope));
      return;
    }
    if (node.type === 'Reply' || node.type === 'Return') {
      paths.push({ node, env });
      return;
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v, env);
  };
  const root = scopeTypesEnc(fn.params, null);
  walk(fn.body, root);
  // A tail \`if\` returns the value each of its branches ends in.
  const tailIf = (branch, env) => {
    if (branch?.type === 'IfExpr') {
      tailIf(branch.then, env);
      tailIf(branch.else, env);
      return;
    }
    const scope = scopeTypesEnc(null, branch?.body, env);
    const last = branch?.body?.at(-1);
    if (last?.type !== 'ImplicitReturn') return;
    if (last.expr?.type === 'IfExpr') tailIf(last.expr, scope);
    else paths.push({ node: { fields: [{ positional: true, expr: last.expr, ...(last.typeNameEnc !== undefined && { typeEnc: last.typeNameEnc }) }] }, env: scope });
  };
  const tail = fn.body.at(-1);
  if (tail?.type === 'ImplicitReturn' && tail.expr?.type === 'IfExpr') tailIf(tail.expr, root);
  return paths;
}

// A name's type: the typer's (src/typing.js), else the scope's.
const nameTy = (field, name, env) => field.binding?.ty ?? env.get(name);
// A value's type: by its parts, else the name's it reads. An \`if\` whose branches differ is
// their union, the typer's (src/typing.js), where its parts give none.
const valueTy = (e, env) => inferType(e, env) ?? ((e?.type === 'Identifier' || e?.type === 'RefRead') ? e.binding?.ty ?? e.ty
  : e?.type === 'IfExpr' ? e.ty : undefined);
function fieldTypeEnc(field, env) {
  if (field?.typeEnc !== undefined) return field.typeEnc;
  const expr = field?.value ?? field?.expr;
  // A sigil field (\`:x\`), or a positional one naming a local (\`-> retries\`).
  if (!expr) return nameTy(field, field.sigil ?? field.name, env);
  // A function written as the value: a function of its signature.
  if (expr.type === 'Function') return fnOf([fnSignatureForm(withTailReply({ ...expr, name: '', body: expr.body ?? [{ type: 'Reply', fields: [{ expr: expr.expr, type: null, positional: true }] }] }))[1]]);
  return valueTy(expr, env);
}

const fieldName = (field) => ('sigil' in field ? field.sigil : field.key) ?? null;

// Two encoded types as one: their members, `Anything` absorbing the rest.
export const mergeTypesEnc = (a, b) => {
  if (a === undefined || b === undefined) return undefined;
  const all = [...new Set([...encMembers(a), ...encMembers(b)])];
  if (all.includes('Anything')) return 'Anything';
  return all.length === 1 ? all[0] : intern(unionOf(all));
};

// Adds one path's slots, merging them into an alternative with the same slots.
function addAlternative(alternatives, slots) {
  const same = alternatives.find(alt => alt.length === slots.length && alt.every((s, i) => s.name === slots[i].name));
  if (same) same.forEach((s, i) => { s.typeEnc = mergeTypesEnc(s.typeEnc, slots[i].typeEnc); });
  else alternatives.push(slots.map(s => ({ ...s })));
}

// `{ alternatives: [[{ name, typeEnc }]], orSelf }`. A `name` is null for a positional slot.
// A function's lambda locals (\`g = (x Integer) -> x + 1\`), by name. A name bound more
// than once isn't one.
export function lambdaLocals(body) {
  const bound = new Map();
  const scan = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(scan); return; }
    if (n.type === 'Assign' && typeof n.name === 'string') bound.set(n.name, bound.has(n.name) ? null : n.value);
    for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
  };
  scan(body);
  return new Map([...bound].filter(([, v]) => v?.type === 'Function'));
}

export { bodyValue } from './type_infer.js';

// A lambda written \`(x Integer) -> x + 1\` keeps its value as \`expr\`: as one with a body.
export const bodied = (fn) => (fn.body ? fn : { ...fn, body: [{ type: 'ImplicitReturn', expr: fn.expr }] });

// A braced body's tail value is its reply: the function as one that replies it, for its
// shapes. A writer's (`!`) or a silent function's (`.`) tail is a statement.
export function withTailReply(fn) {
  if (typeof fn.name === 'string' && (fn.name.endsWith('!') || fn.name.endsWith('.'))) return fn;
  const body = fn.body;
  const last = Array.isArray(body) ? body[body.length - 1] : null;
  if (!((last?.type === 'ImplicitReturn' || last?.type === 'ExprStatement') && last.expr)) return fn;
  if (last.type === 'ImplicitReturn' && last.expr.type === 'IfExpr') return fn;
  // A tail \`v as T\` replies a T.
  const typed = last.typeNameEnc !== undefined ? { typeEnc: last.typeNameEnc } : {};
  return { ...fn, body: [...body.slice(0, -1), { type: 'Reply', fields: [{ expr: last.expr, type: null, positional: true, ...typed }], tailValue: true }] };
}

// A reply of one call forwards the call's whole reply (notes/every-name-is-typed-2026-12-08.md):
// \`forward(call)\`, given, is the call's shapes, and they are this path's.
const forwardedCall = (fields) => (fields.length === 1 && fields[0].positional !== false && fields[0].typeEnc === undefined
  && ['FunctionCallExpr', 'DotCallExpr'].includes(fields[0].expr?.type) ? fields[0].expr : null);

// A reply of a local bound whole to one call's reply (\`r Tuple = b.pair()\`, as a forward is
// lowered: src/as_check.js): that call, by the local's name. Not a nested function's.
const tupleCalls = (body) => {
  const out = new Map();
  const scan = (n) => {
    if (!n || typeof n !== 'object' || n.type === 'Function') return;
    if (Array.isArray(n)) { n.forEach(scan); return; }
    if (typedBind(n) && holdsTuple(n) && typeof n.name === 'string') {
      const v = n.value?.type === 'AsExpr' ? n.value.expr : n.value;
      out.set(n.name, out.has(n.name) || !['FunctionCallExpr', 'DotCallExpr'].includes(v?.type) ? null : v);
    }
    for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
  };
  scan(body);
  return out;
};

export function returnShapes(fn, forward = null) {
  const alternatives = [];
  let orSelf = false;
  let opaque = false;
  const bound = forward ? tupleCalls(fn.body) : null;
  for (const { node, env } of returnPaths(fn)) {
    const fields = node.fields ?? [];
    if (fields[0]?.selfReturn) { orSelf = true; continue; }
    const local = fields.length === 1 && fields[0].localObject ? bound?.get(fields[0].name) : null;
    const call = forward && (forwardedCall(fields) ?? local);
    const theirs = call ? forward(call) : null;
    if (theirs) {
      for (const alt of theirs.alternatives) addAlternative(alternatives, alt);
      orSelf ||= theirs.orSelf;
      opaque ||= theirs.opaque;
      continue;
    }
    // A spread of a value of a known shape gives that shape's slots; of any other, none known.
    const spreadSlots = (f) => {
      const t = f.expr ? f.expr.ty ?? inferType(f.expr, env) : nameTy(f, f.name, env);
      // A run's count is known only as it runs.
      if (!isShapeEnc(t) || hasRun(t)) return null;
      return (Array.isArray(t) ? t : [t]).flatMap(e => (e !== null && typeof e === 'object' && !Array.isArray(e)
        ? Object.entries(e).map(([name, typeEnc]) => ({ name, typeEnc }))
        : [{ name: null, typeEnc: e }]));
    };
    // A reply of one tuple holding a run (a rest param's) is its values, of no shape known here.
    const soleTuple = fields.length === 1 && fields[0].positional && !fields[0].spread && hasRun(fieldTypeEnc(fields[0], env));
    if (soleTuple || fields.some(f => f.rest || (f.spread && !spreadSlots(f)))) opaque = true;
    // A reply of one value typed by a shape (a call's reply, an \`if\` of calls) is its values: a
    // call passes its tuple on (notes/every-name-is-typed-2026-12-08.md).
    const sole = fields.length === 1 && fields[0].positional !== false && fields[0].expr && isShapeEnc(fields[0].expr.ty) ? spreadSlots(fields[0]) : null;
    addAlternative(alternatives, sole ?? fields.flatMap(f => {
      if (f.spread) return spreadSlots(f) ?? [];
      const enc = fieldTypeEnc(f, env);
      return [{ name: fieldName(f), typeEnc: enc }];
    }));
  }
  return { alternatives, orSelf, opaque };
}

// What a call on a function of its own replies (a lambda local of \`within\`, else a function
// \`named(name)\` gives), its own forwards followed: null when there's no such function, or the
// call comes back into one being resolved. \`other(call)\`: what any other call it forwards
// replies (a call on an instance), or null.
export function ownCallShapes(named, within, call, seen = new Set(), other = null) {
  const name = call.callee.name;
  const local = within && Array.isArray(within.body) ? lambdaLocals(within.body).get(name) : undefined;
  const fns = local ? [local] : named(name);
  if (!fns.length || fns.some(f => seen.has(f))) return null;
  return mergeShapes(fns.map(f => returnShapes(withTailReply(bodied(f)), (c) => (
    c.type === 'FunctionCallExpr' && c.callee?.type === 'Identifier' ? ownCallShapes(named, f, c, new Set([...seen, f]), other)
      : other ? other(c) : null))));
}

// What several clauses can return between them, as one shape.
export function mergeShapes(shapes) {
  const alternatives = [];
  for (const shape of shapes) for (const alt of shape.alternatives) addAlternative(alternatives, alt);
  return { alternatives, orSelf: shapes.some(s => s.orSelf), opaque: shapes.some(s => s.opaque) };
}

// The same shape from a doc entry.
export function docReturnShapes(sig) {
  const alternatives = (sig.returnAlternatives ?? (sig.returns ? [sig.returns] : []))
    .map(alt => alt.map(r => ({ name: r.positional ? null : r.name, typeEnc: r.typeEnc === undefined ? 'Anything' : r.typeEnc })));
  return { alternatives, orSelf: !!sig.returnsSelf, opaque: false };
}

// A key a caller can rely on: in every alternative, typed as the union of them.
export function fieldAcrossReturns(sig, name) {
  const alternatives = sig?.returnAlternatives ?? (sig?.returns ? [sig.returns] : []);
  if (alternatives.length === 0) return null;
  const found = alternatives.map(alt => alt.find(r => r.name === name));
  if (found.some(r => !r)) return null;
  return { name, typeEnc: found.map(r => (r.typeEnc === undefined ? 'Anything' : r.typeEnc)).reduce(mergeTypesEnc) };
}
