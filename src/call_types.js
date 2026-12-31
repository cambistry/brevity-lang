import { returnShapes, withTailReply, lambdaLocals, bodied } from './return_shapes.js';
import { isUnion, isShape, isNamedEntries, fnSignature, isSelf, isRun, hasRun, replyShapes, intern } from './type_enc.js';
import { typed } from './typing.js';
import { holdsTuple } from './shape_holds.js';
import { declaredBind, objectConstructor } from './ast.js';

// The shape of a call's reply, where its function, the actor's own, has one
// (notes/object-model-2026-12-02.md): \`replyShape\` on the call, its positional count and its
// named fields, so a target reads its values from the reply as it comes, with no Tuple built
// for it. Read from the typer's reply for the function (src/typing.js \`replyTy\`): one shape,
// with no run of values of no known count. One that may reply the actor (\`repliesSelf\`: a writer)
// has none, and its call is marked \`replyOrSelf\`: its reply may hold no value.
export const replyShapeOf = (...res) => {
  const each = res.flatMap(re => (re === undefined ? [undefined] : replyShapes(re))).map(sh => {
    if (!Array.isArray(sh) || hasRun(sh)) return null;
    const named = sh.filter(isNamedEntries);
    return named.length > 1 ? null : { pos: sh.length - named.length, named: named.length ? Object.keys(named[0]) : [] };
  });
  const [first] = each;
  return first && each.every(x => x && JSON.stringify(x) === JSON.stringify(first)) ? first : null;
};
export function markReplyShapes(ast) {
  for (const actor of ast.actors || []) {
    const shapes = new Map();
    const orSelves = new Set();
    const shapeOf = (name) => {
      if (shapes.has(name)) return shapes.get(name);
      const fns = (actor.functions || []).filter(f => f.name === name);
      let shape = null;
      if (fns.length) {
        if (fns.some(f => f.repliesSelf)) orSelves.add(name);
        // Its clauses' replies: an empty overload (\`f = Function()\`) declares the family, and replies none.
        const clauses = fns.filter(f => !f.emptyOverload && !f.actorDef);
        if (!orSelves.has(name) && clauses.length) shape = replyShapeOf(...clauses.map(f => f.replyTy));
      }
      shapes.set(name, shape);
      return shape;
    };
    // A function bound in the body being visited (\`bump! = (x) -> { … }\`), by its name: a writer
    // among them can return self too.
    let locals = new Map();
    const localOrSelf = (name) => !!locals.get(name)?.repliesSelf;
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      for (const v of Object.values(n)) if (v && typeof v === 'object') visit(v);
      // A lambda, given to what calls it (a List function's): its own reply, as a call's is read.
      if (n.type === 'Function') {
        if (n.repliesSelf) Object.defineProperty(n, 'replyOrSelf', { value: true, configurable: true, enumerable: false });
        else if (replyShapeOf(n.replyTy)) Object.defineProperty(n, 'replyShape', { value: replyShapeOf(n.replyTy), configurable: true, enumerable: false });
        return;
      }
      // A call, or a reference to the function (\`&f\`, called by what it's given to).
      const name = n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && !n.inheritedCall && !n.outerFnCall ? n.callee.name
        : n.type === 'FnRef' ? n.name : null;
      if (name === null) return;
      if (locals.has(name)) {
        if (localOrSelf(name)) Object.defineProperty(n, 'replyOrSelf', { value: true, configurable: true, enumerable: false });
        else if (n.type === 'FunctionCallExpr' && replyShapeOf(locals.get(name).replyTy)) Object.defineProperty(n, 'replyShape', { value: replyShapeOf(locals.get(name).replyTy), configurable: true, enumerable: false });
        return;
      }
      const shape = shapeOf(name);
      if (shape) Object.defineProperty(n, 'replyShape', { value: shape, configurable: true, enumerable: false });
      if (orSelves.has(name)) Object.defineProperty(n, 'replyOrSelf', { value: true, configurable: true, enumerable: false });
    };
    for (const fn of actor.functions || []) {
      locals = lambdaLocals(fn.body);
      visit(fn.body);
    }
    locals = new Map();
    visit(actor.initBody);
    visit(actor.constructorBody);
  }
}

// An \`if\` whose value is a tuple (\`x, y = if (c) pair() else other()\`): its value is its branch's,
// and a call's value is its whole tuple (notes/every-name-is-typed-2026-12-08.md), so each branch's
// value is its whole reply, never its one value (\`tuple\`). Where the \`if\` is a value held or
// taken apart: a destructure's source, a bind's or a cell's value, typed by the typer as a tuple.
export function markTupleIfs(ast) {
  // A shape of several values or of named ones; of a union (branches of different shapes), any.
  const several = (t) => (isUnion(t) ? t.slice(1).some(several) : isShape(t) && (t.length !== 1 || isNamedEntries(t[0])));
  // A branch's value of one value, taken whole, is a tuple of it: \`(5)\`, as \`(5, 6)\` is a tuple of two.
  const asTuple = (v) => typed(objectConstructor([{ positional: true, expr: v, type: null }]), intern([v.ty]));
  // \`apart\`: the \`if\` is taken apart (a destructure's source), where its branches of one value are
  // tuples of it. One held whole keeps its value of one as it is (a Tuple in an \`Anything\` slot).
  const mark = (ifx, apart) => {
    Object.defineProperty(ifx, 'tuple', { value: true, configurable: true, enumerable: false });
    for (const br of [ifx.then, ifx.else]) {
      if (br?.type === 'IfExpr') { if (!br.boolOp) mark(br, apart); continue; }
      const tail = br?.body?.at(-1)?.type === 'ImplicitReturn' ? br.body.at(-1) : null;
      const v = br?.expr ?? tail?.expr;
      if (v?.type === 'IfExpr' && !v.boolOp) { mark(v, apart); continue; }
      if (!apart || !v || isShape(v.ty) || v.ty === undefined) continue;
      if (br.expr) br.expr = asTuple(v); else tail.expr = asTuple(v);
    }
  };
  const visit = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(visit); return; }
    const v = n.type === 'DestructureAssign' ? n.source : n.type === 'Assign' || n.type === 'StateAssign' ? n.value : null;
    if (v?.type === 'IfExpr' && !v.boolOp && several(v.ty)) mark(v, n.type === 'DestructureAssign');
    for (const [k, x] of Object.entries(n)) if (k !== 'loc' && k !== 'binding' && k !== 'declares' && x && typeof x === 'object') visit(x);
  };
  for (const actor of ast.actors || []) visit([actor.functions, actor.initBody, actor.constructorBody]);
}

// The reply type of a call to the actor's own function \`name\`, when it has one return of one
// value with a known type.
export function ownCallType(actor, name) {
  const fns = (actor.functions || []).filter(f => f.name === name);
  if (fns.length !== 1 || fns[0].params?.some(p => p.rest)) return undefined;
  const { alternatives, orSelf, opaque } = returnShapes(withTailReply(bodied(fns[0])));
  const [only] = alternatives;
  if (orSelf || opaque || alternatives.length !== 1 || only.length !== 1 || only[0].name) return undefined;
  const t = only[0].typeEnc;
  return t !== undefined && t !== 'Anything' && !isUnion(t) ? t : undefined;
}

// A reply that forwards a call's reply whole (`return b.one()`, bound by src/as_check.js to
// a local Tuple): the types it forwards, as the sender knows them
// (notes/untyped-messages-are-suspect-2026-11-27.md), the call's type as the typer found it
// (src/typing.js), when it has one shape of known types. Kept on the reply as \`forwardFields\`,
// typed fields each target tags as it tags its own.
export function markForwardedReplies(ast) {
  // Each slot is typed: a dynamic one's tag is read off its value, among its type's members
  // (src/slot_tags.js). A run's slots are its values', as they were made.
  const known = (t) => t !== undefined && !isRun(t);
  // A call's reply as its type gives it: one value, or a shape's entries.
  const fieldsOf = (v) => {
    const t = (v?.type === 'AsExpr' ? v.expr : v)?.ty;
    // A tuple holding a run is tagged by its values, as they were made.
    // A lone \`Anything\`, or a union of replies of their own shapes, gives no one shape: the
    // reply keeps the tags it came with.
    if (t === undefined || t === null || t === 'Anything' || hasRun(t)) return null;
    if (isUnion(t) && t.slice(1).some(isShape)) return null;
    const slots = (isShape(t) ? t : [t]).flatMap(e => (isNamedEntries(e) ? Object.entries(e).map(([name, typeEnc]) => ({ name, typeEnc })) : [{ name: null, typeEnc: e }]));
    if (!slots.every(x => known(x.typeEnc))) return null;
    return slots.map(x => (x.name ? { key: x.name, ty: x.typeEnc } : { positional: true, ty: x.typeEnc }));
  };
  const replies = (body) => {
    const out = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object' || n.type === 'Function') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'Reply' || n.type === 'Return') out.push(n);
      for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
    };
    walk(body);
    return out;
  };
  const isForward = (r) => r.fields?.length === 1 && r.fields[0].localObject;
  for (const actor of ast.actors) {
    // A function value's body is a function's own: its replies forward what its locals hold.
    const values = [];
    const collect = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(collect); return; }
      if (n.type === 'Function' && Array.isArray(n.body)) values.push(n);
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && k !== 'binding' && k !== 'declares' && v && typeof v === 'object') collect(v);
    };
    collect(actor.functions); collect(actor.constructorBody); collect(actor.initBody);
    for (const fn of [...(actor.functions || []), { body: actor.constructorBody }, ...values]) {
      if (!Array.isArray(fn.body)) continue;
      // The locals holding a call's reply whole, by name.
      const objects = new Map();
      const scan = (n) => {
        if (!n || typeof n !== 'object' || n.type === 'Function') return;
        if (Array.isArray(n)) { n.forEach(scan); return; }
        if (n.type === 'Assign' && typeof n.name === 'string' && declaredBind(n) && holdsTuple(n)) objects.set(n.name, n.value);
        for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
      };
      for (const st of actor.initBody || []) scan(st);
      scan(fn.body);
      for (const r of replies(fn.body)) {
        const fields = isForward(r) && objects.has(r.fields[0].name) ? fieldsOf(objects.get(r.fields[0].name)) : null;
        // On the reply, and on its one field, where a target that tags fields alone finds it.
        if (fields) for (const at of [r, r.fields[0]]) Object.defineProperty(at, 'forwardFields', { value: fields, configurable: true, enumerable: false });
      }
    }
  }
}

// The fields a function replies, typed, when it has one return of known types: a lambda's
// reply is tagged with them as a function's is (notes/untyped-messages-are-suspect-2026-11-27.md),
// read from its type (src/typing.js). Null when not known.
export function replyFieldsOf(fn) {
  if (!fn || fn.params?.some(p => p.rest)) return null;
  const re = fnSignature(fn.ty)?.re;
  if (!Array.isArray(re) || isUnion(re) || !re.length || re.some(isSelf)) return null;
  const only = re.flatMap(e => (isNamedEntries(e) ? Object.entries(e).map(([name, typeEnc]) => ({ name, typeEnc })) : [{ name: null, typeEnc: e }]));
  // Each slot is typed: a dynamic one's tag is read off its value, among its type's members, and a
  // tuple's is its shape (notes/tuple-2026-12-06.md), read off it (src/slot_tags.js). A run's
  // slots are its values', as they were made.
  if (!only.every(x => x.typeEnc !== undefined && !isRun(x.typeEnc))) return null;
  return only.map(x => (x.name ? { key: x.name, ty: x.typeEnc } : { positional: true, ty: x.typeEnc }));
}
