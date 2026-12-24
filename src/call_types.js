import { returnShapes, mergeShapes, withTailReply, lambdaLocals, bodied, docReturnShapes, ownCallShapes } from './return_shapes.js';
import { isUnion, isInstance, ownNames, isShape, isNamedEntries, fnSignature, isSelf, isRun, hasRun } from './type_enc.js';
import { isShapeEnc, holdsTuple, typedTy } from './shape_holds.js';
import { receiverClassesBy, classEncIn } from './receiver_classes.js';
import { typedBind } from './ast.js';

// The shape of a call's reply, where its function, the actor's own, has one
// (notes/object-model-2026-12-02.md): \`replyShape\` on the call, its positional count and its
// named fields, so a target reads its values from the reply as it comes, with no Tuple built
// for it. A function that can return self, or spreads a Tuple of no known shape, has none.
// A call of one that can return self (a writer) is marked \`replyOrSelf\`: its reply may hold
// no value.
export function markReplyShapes(ast) {
  for (const actor of ast.actors || []) {
    const shapes = new Map();
    const orSelves = new Set();
    const shapeOf = (name) => {
      if (shapes.has(name)) return shapes.get(name);
      shapes.set(name, null); // a recursive call doesn't shape itself
      const fns = (actor.functions || []).filter(f => f.name === name);
      let shape = null;
      if (fns.length) {
        const { alternatives, orSelf, opaque } = mergeShapes(fns.map(f => returnShapes(withTailReply(f))));
        if (orSelf) orSelves.add(name);
        if (alternatives.length === 1 && !orSelf && !opaque) {
          const alt = alternatives[0];
          shape = { pos: alt.filter(f => f.name == null).length, named: alt.filter(f => f.name != null).map(f => f.name) };
        }
      }
      shapes.set(name, shape);
      return shape;
    };
    // A function bound in the body being visited (\`bump! = (x) -> { … }\`), by its name: a writer
    // among them can return self too.
    let locals = new Map();
    const localOrSelf = (name) => {
      const l = locals.get(name);
      return !!l && returnShapes(withTailReply({ ...bodied(l), name })).orSelf;
    };
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      for (const v of Object.values(n)) if (v && typeof v === 'object') visit(v);
      // A call, or a reference to the function (\`&f\`, called by what it's given to).
      const name = n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && !n.inheritedCall && !n.outerFnCall ? n.callee.name
        : n.type === 'FnRef' ? n.name : null;
      if (name === null) return;
      if (locals.has(name)) {
        if (localOrSelf(name)) Object.defineProperty(n, 'replyOrSelf', { value: true, configurable: true, enumerable: false });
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
// (notes/untyped-messages-are-suspect-2026-11-27.md): the shape of the function called, on
// a class of this file or in a service's document, when it has one return of known types.
// Kept on the reply as `forwardFields`, typed fields each target tags as it tags its own.
export function markForwardedReplies(ast, remotesParsed = {}) {
  const byName = new Map(ast.actors.map(a => [a.name ?? null, a]));
  // A class by its encoded type (a public one's is \`:C\`, its name \`C__pub\` here).
  const byEnc = new Map(ast.actors.filter(a => a.name).map(a => [classEncIn(ast, a.name), a]));
  const dependencyNames = new Set((ast.dependencies || []).filter(d => d.type === 'Dependency').map(d => d.name));
  const classOfType = (t) => {
    if (!isInstance(t)) return null;
    if (byEnc.has(t)) return byEnc.get(t);
    const names = ownNames(t);
    return names?.length === 1 ? byName.get(names[0]) ?? null : null;
  };
  const classOfConstruction = (v) => (v?.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier' && byName.get(v.callee.name)?.name ? byName.get(v.callee.name) : null);
  // A tuple's slot, or a run's, is tagged by what it holds, as its value says.
  const known = (t) => t !== undefined && t !== 'Anything' && !isShapeEnc(t) && !isRun(t) && !isUnion(t);
  const fieldsOf = (shape) => {
    if (!shape || shape.orSelf || shape.opaque || shape.alternatives.length !== 1) return null;
    const [only] = shape.alternatives;
    if (!only.every(x => known(x.typeEnc))) return null;
    return only.map(x => (x.name ? { key: x.name, typeEnc: x.typeEnc } : { positional: true, typeEnc: x.typeEnc }));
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
  // A call's reply as its type gives it (src/typing.js): one value, or a shape's entries.
  const tyShape = (v) => {
    const t = (v?.type === 'AsExpr' ? v.expr : v)?.ty;
    // A tuple holding a run is tagged by its values, as they were made.
    if (t === undefined || t === null || hasRun(t)) return null;
    const slots = (isShape(t) ? t : [t]).flatMap(e => (isNamedEntries(e) ? Object.entries(e).map(([name, typeEnc]) => ({ name, typeEnc })) : [{ name: null, typeEnc: e }]));
    return { alternatives: [slots], orSelf: false, opaque: false };
  };

  // What a function of a class replies. One whose every reply forwards a call's whole replies
  // what that call does.
  const shapes = new Map();
  const fnShape = (cls, method) => {
    const fns = (cls.functions || []).filter(f => f.name === '@' + method || f.name === method);
    if (fns.length !== 1 || fns[0].params?.some(p => p.rest)) return null;
    const fn = fns[0];
    if (shapes.has(fn)) return shapes.get(fn);
    shapes.set(fn, null); // a recursive call doesn't type itself
    const rs = Array.isArray(fn.body) ? replies(fn.body) : [];
    let shape;
    if (rs.length && rs.every(isForward)) {
      const each = rs.map(r => forwardFields(cls, fn).get(r));
      const [first] = each;
      shape = first && each.every(f => f && JSON.stringify(f) === JSON.stringify(first))
        ? { alternatives: [first.map(f => ({ name: f.key ?? null, typeEnc: f.typeEnc }))], orSelf: false, opaque: false } : null;
    } else {
      shape = returnShapes(withTailReply(bodied(fn)));
    }
    shapes.set(fn, shape);
    return shape;
  };
  // A name's classes, by its type (receiverClassesBy: a union's members').
  const classesOfType = (t) => receiverClassesBy(t, classOfType);
  // The classes an expression's value is an actor of: a name bound to one or a union of them, a
  // construction, or a call that returns its receiver (`b.inc!()`).
  const classesOf = (env, o) => {
    if (o?.type === 'Identifier' || o?.type === 'RefRead') return env.get(o.name) ?? classesOfType(o.outerTypeEnc);
    if (o?.type === 'FunctionCallExpr') return [classOfConstruction(o)].filter(Boolean);
    if (o?.type === 'DotCallExpr') {
      return classesOf(env, o.object).filter(cls => {
        const shape = fnShape(cls, o.method);
        return shape?.orSelf && !shape.alternatives.length;
      });
    }
    return [];
  };
  const callShape = (env, v, actor = null, within = null) => {
    if (v?.type === 'AsExpr') v = v.expr;
    // An own function's (the actor's, or a lambda local of the function forwarding it).
    if (actor && v?.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier') {
      return ownCallShapes((name) => (actor.functions || []).filter(f => f.name === name && !f.params?.some(p => p.rest)), within, v, new Set(), (c) => callShape(env, c));
    }
    if (v?.type !== 'DotCallExpr') return null;
    const o = v.object;
    if (o?.type === 'Identifier' && dependencyNames.has(o.name) && !env.has(o.name)) {
      const sigs = remotesParsed[o.name]?.[v.method];
      return sigs?.length === 1 ? docReturnShapes(sigs[0]) : null;
    }
    // On a union's: each class's method a path of the call.
    const shapes = classesOf(env, o).map(cls => fnShape(cls, v.method));
    return shapes.length && !shapes.includes(null) ? (shapes.length === 1 ? shapes[0] : mergeShapes(shapes)) : null;
  };
  // Each forwarding reply of a function, with its fields (null when not known).
  const analysed = new Map();
  const forwardFields = (actor, fn) => {
    if (analysed.has(fn)) return analysed.get(fn);
    const out = new Map();
    analysed.set(fn, out);
    if (!Array.isArray(fn.body)) return out;
    // The names bound to an actor of a class of this file, and the locals forwarded.
    const env = new Map();
    const bind = (name, ks) => { if (ks.length) env.set(name, ks); };
    for (const c of actor.stateVarDecls || []) bind(c.name, classesOfType(c.typeNameEnc));
    for (const p of fn.params || []) bind(p.name, classesOfType(p.typeEnc));
    const objects = new Map();
    const scan = (n) => {
      if (!n || typeof n !== 'object' || n.type === 'Function') return;
      if (Array.isArray(n)) { n.forEach(scan); return; }
      if ((n.type === 'Assign' || n.type === 'StateAssign') && typeof n.name === 'string') {
        const ks = classesOfType(typedTy(n));
        bind(n.name, ks.length ? ks : [classOfConstruction(n.value)].filter(Boolean));
        if (typedBind(n) && holdsTuple(n)) objects.set(n.name, n.value);
      }
      for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
    };
    for (const st of actor.initBody || []) scan(st);
    scan(fn.body);
    for (const r of replies(fn.body)) {
      if (isForward(r) && objects.has(r.fields[0].name)) {
        const v = objects.get(r.fields[0].name);
        out.set(r, fieldsOf(tyShape(v) ?? callShape(env, v, actor, fn)));
      }
    }
    return out;
  };
  for (const actor of ast.actors) {
    for (const fn of [...(actor.functions || []), { body: actor.constructorBody }]) {
      for (const [r, fields] of forwardFields(actor, fn)) {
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
  // A tuple's tag is its shape, which only its value gives (notes/tuple-2026-12-06.md); a run's too.
  if (!only.every(x => x.typeEnc !== undefined && x.typeEnc !== 'Anything' && !isShapeEnc(x.typeEnc) && !isRun(x.typeEnc) && !isUnion(x.typeEnc))) return null;
  return only.map(x => (x.name ? { key: x.name, typeEnc: x.typeEnc } : { positional: true, typeEnc: x.typeEnc }));
}
