import { returnShapes, withTailReply, scopeTypesEnc, lambdaLocals, bodied } from './return_shapes.js';
import { buildTypeTable } from './codegen/type_table.js';
import { isUnion, isInstance, ownNames } from './type_enc.js';
import { markSendOperands, isSendOperand } from './codegen/send_operands.js';

// The type of a call to a function of this actor, or of one enclosing it
// (src/outer_reads.js marks those `outerFnCall`), when that function has one
// return of one value with a known type: `f()` of `f = () -> 16` is an Integer.
// Kept on a call that is an operand (`resultTypeEnc`, encoded) for inference
// (src/type_infer.js), so `x Integer = f() + #f()`
// is Integer arithmetic on every target.

const BUILT_IN_METHODS = new Set(['TextMethodExpr', 'ListMethodExpr', 'BlobMethodExpr', 'GraphemeTextMethodExpr', 'MathMethodExpr']);

const cellTypes = (actor) => new Map((actor.stateVarDecls || []).filter(d => d.name && d.typeNameEnc !== undefined).map(d => [d.name, d.typeNameEnc]));

// The reply type of a call to the actor's own function \`name\`, when it has one.
export function ownCallType(actor, name) {
  const fns = (actor.functions || []).filter(f => f.name === name);
  return fns.length === 1 ? soleReplyType(fns[0], cellTypes(actor)) : undefined;
}

// A function's reply type, when it has one return of one value with a known type.
function soleReplyType(fn, scope) {
  if (fn.params?.some(p => p.rest)) return undefined;
  const { alternatives, orSelf, opaque } = returnShapes(withTailReply(bodied(fn)), scope);
  const [only] = alternatives;
  if (orSelf || opaque || alternatives.length !== 1 || only.length !== 1 || only[0].name) return undefined;
  const t = only[0].typeEnc;
  return t !== undefined && t !== 'Anything' && !isUnion(t) ? t : undefined;
}

// A function's lambda locals, each typed by its body, with the function's cells, params
// and locals in scope.
function lambdaReplyTypes(actor, fn) {
  const lambdas = lambdaLocals(fn?.body);
  const params = new Set((fn?.params || []).map(p => p?.name));
  const scope = scopeTypesEnc(fn?.params, fn?.body, cellTypes(actor));
  const types = new Map();
  return (name) => {
    const lambda = lambdas.get(name);
    if (!lambda || params.has(name)) return null;
    if (!types.has(name)) {
      types.set(name, undefined); // a recursive call doesn't type itself
      types.set(name, soleReplyType(lambda, scope));
    }
    return { type: types.get(name) };
  };
}

export function markCallResultTypes(ast) {
  const byName = new Map(ast.actors.map(a => [a.name ?? null, a]));
  const resultOf = new Map();
  const typeOf = (actor, name) => {
    const key = `${actor.name ?? ''}\u0000${name}`;
    if (resultOf.has(key)) return resultOf.get(key);
    resultOf.set(key, undefined); // a recursive call doesn't type itself
    const fns = (actor.functions || []).filter(f => f.name === name);
    // Its actor's cells are in scope: \`@get = () -> n\` replies \`n\`'s type.
    const type = fns.length === 1 ? soleReplyType(fns[0], cellTypes(actor)) : undefined;
    resultOf.set(key, type);
    return type;
  };
  // A call on an actor of one of the file's classes (`k.n()`, `k` bound by `k = K()`,
  // typed with the class, or a cell of it; or \`K().n()\`), as an operand, types as that class's
  // function does. Elsewhere its reply claims no type: an unannotated bind of it
  // takes none.
  const classOfType = (t) => {
    if (!isInstance(t)) return null;
    const names = ownNames(t);
    return names?.length === 1 ? byName.get(names[0]) ?? null : null;
  };
  const classOfValue = (v) => (v?.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier' && byName.get(v.callee.name)?.name ? byName.get(v.callee.name) : null);
  const actorsBound = (actor, fn) => {
    const env = new Map();
    for (const c of actor.stateVarDecls || []) { const k = classOfType(c.typeNameEnc); if (k) env.set(c.name, k); }
    for (const p of fn?.params || []) { const k = classOfType(p.typeEnc); if (k) env.set(p.name, k); }
    const scan = (n) => {
      if (!n || typeof n !== 'object' || n.type === 'Function') return;
      if (Array.isArray(n)) { n.forEach(scan); return; }
      if ((n.type === 'Assign' || n.type === 'TypedAssign') && n.name) {
        const k = classOfType(n.typeNameEnc) ?? classOfValue(n.value);
        if (k) env.set(n.name, k);
      }
      for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
    };
    scan(fn?.body ?? actor.constructorBody);
    return env;
  };
  const markSends = (actor, fn) => {
    const env = actorsBound(actor, fn);
    // A send a reply returns (\`return r: b.one()\`) is typed as an operand is: its reply's tag.
    const replied = new WeakSet();
    const findReplies = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(findReplies); return; }
      if (n.type === 'Reply' || n.type === 'Return') for (const f of n.fields || []) for (const v of [f?.expr, f?.value]) if (v?.type === 'DotCallExpr') replied.add(v);
      for (const v of Object.values(n)) if (v && typeof v === 'object') findReplies(v);
    };
    findReplies(fn?.body ?? actor.constructorBody);
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      for (const v of Object.values(n)) if (v && typeof v === 'object') visit(v);
      if (n.type !== 'DotCallExpr' || n.resultTypeEnc !== undefined || !(isSendOperand(n) || replied.has(n))) return;
      const o = n.object;
      // An outer name (`class`, a cell of an enclosing actor) carries the actor it names;
      // a construction (`K().n()`), the class it makes.
      const cls = (o?.type === 'Identifier' || o?.type === 'RefRead') ? env.get(o.name) ?? (o.outerTypeEnc ? byName.get(o.outerTypeEnc) : null) : classOfValue(o);
      if (!cls) return;
      const t = typeOf(cls, '@' + n.method) ?? typeOf(cls, n.method);
      if (t !== undefined) n.resultTypeEnc = t;
    };
    visit(fn?.body ?? actor.constructorBody);
  };
  markSendOperands(ast);
  for (const actor of ast.actors) {
    for (const fn of actor.functions || []) markSends(actor, fn);
    markSends(actor, null);
  }
  const hasFn = (a, name, seen) => {
    if (!a || seen.has(a)) return false;
    seen.add(a);
    return (a.functions || []).some(f => f.name === name) || (a.supertypes || []).some(st => hasFn(byName.get(st.supertype), name, seen));
  };
  for (const actor of ast.actors) {
    // An operand needs it, and so does a call replied as a value (`return f(x)`), whose
    // reply takes its tag from it. Elsewhere a call's reply says its own type.
    const visit = (node, operand = false) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => visit(n)); return; }
      // A field's value: a positional one's \`expr\`, a named one's \`value\`.
      if (node.type === 'Reply' || node.type === 'Return') {
        for (const f of node.fields || []) {
          if (f?.expr) visit(f.expr, true);
          if (f?.value) visit(f.value, true);
          for (const [k, v] of Object.entries(f || {})) if (k !== 'expr' && k !== 'value' && v && typeof v === 'object') visit(v);
        }
        return;
      }
      const arith = node.type === 'BinaryExpr' || node.type === 'UnaryExpr';
      // A field read on a call's result (`f().status`) reads the reply as its type.
      if (node.type === 'DotAccessExpr') {
        visit(node.object, true);
        for (const [k, v] of Object.entries(node)) if (k !== 'object' && v && typeof v === 'object') visit(v);
      } else if (BUILT_IN_METHODS.has(node.type)) {
        // A built-in method's arg (`List.size(f())`): the reply read as its type.
        for (const a of node.args || []) visit(a, true);
      } else for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v, arith);
      if (!operand || node.type !== 'FunctionCallExpr' || node.callee?.type !== 'Identifier' || node.resultTypeEnc !== undefined) return;
      // A lambda local is the function's own name, before the actor's.
      const lambda = lambdaOf?.(node.callee.name);
      if (lambda) {
        if (lambda.type !== undefined) node.resultTypeEnc = lambda.type;
        return;
      }
      let owner = node.inheritedFrom ? byName.get(node.inheritedFrom) : node.outerFnCall ? byName.get(node.outerClass ?? null) : actor;
      // A function the class inherits (a parent layer's, `f__base_…`) is its parent's.
      for (const seen = new Set(); owner && !seen.has(owner) && !(owner.functions || []).some(f => f.name === node.callee.name);) {
        seen.add(owner);
        owner = (owner.supertypes || []).map(st => byName.get(st.supertype)).find(p => p && hasFn(p, node.callee.name, new Set())) ?? null;
      }
      if (!owner) return;
      const t = typeOf(owner, node.callee.name);
      if (t === undefined) return;
      node.resultTypeEnc = t;
    };
    let lambdaOf = null;
    for (const fn of actor.functions || []) {
      lambdaOf = lambdaReplyTypes(actor, fn);
      visit(fn.body);
    }
    lambdaOf = null;
    visit(actor.initBody);
    visit(actor.constructorBody);
    visit(actor.initParams);
  }
}

// The type of a field read (`x.count`) of a value whose type the function knows (a
// param, a typed bind, a cell), when the field is required: kept on the read
// (`fieldTypeEnc`) for inference (src/type_infer.js), so a reply of it is tagged.
export function markFieldTypes(ast) {
  const table = new Map([...buildTypeTable(ast).values()].map(e => [e.key, e]));
  if (!table.size) return;
  const fieldOf = (enc, name) => {
    const f = table.get(enc)?.fields?.find(x => x.name === name);
    return f && !f.optional ? f.paramTypeEnc : undefined;
  };
  for (const actor of ast.actors || []) {
    const cells = new Map((actor.stateVarDecls || []).filter(d => typeof d.name === 'string').map(d => [d.name, d.typeNameEnc]));
    const bodies = [...(actor.functions || []).map(f => ({ body: f.body, params: f.params || [] })), { body: actor.initBody, params: actor.initParams || [] }];
    for (const { body, params } of bodies) {
      const env = new Map(cells);
      for (const p of params) if (p?.name && p.typeEnc !== undefined) env.set(p.name, p.typeEnc);
      const scan = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(scan); return; }
        if ((n.type === 'TypedAssign' || n.type === 'RefDecl') && typeof n.name === 'string' && n.typeNameEnc !== undefined) env.set(n.name, n.typeNameEnc);
        for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
      };
      scan(body);
      const typeOf = (o) => (o?.type === 'Identifier' || o?.type === 'RefRead') ? env.get(o.name) : o?.type === 'DotAccessExpr' ? o.fieldTypeEnc : undefined;
      const visit = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(visit); return; }
        for (const v of Object.values(n)) if (v && typeof v === 'object') visit(v);
        // A destructure of a value of a known type: each untyped item is its field's type.
        if (n.type === 'DestructureAssign' && Array.isArray(n.pattern)) {
          const decl = table.get(typeOf(n.source) ?? n.source?.typeNameEnc);
          if (decl) {
            const positional = (decl.fields || []).filter(f => !f.named);
            for (const item of n.pattern) {
              if (!item || item.discard || item.spread || item.typeEnc !== undefined) continue;
              const f = item.positional ? positional[item.idx] : (decl.fields || []).find(x => x.name === (item.key ?? item.name));
              if (f && !f.optional && f.paramTypeEnc !== undefined) {
                item.typeEnc = f.paramTypeEnc;
                if (typeof item.name === 'string') env.set(item.name, f.paramTypeEnc);
              }
            }
          }
          return;
        }
        if (n.type !== 'DotAccessExpr' || n.fieldTypeEnc !== undefined || typeof n.property !== 'string') return;
        const t = fieldOf(typeOf(n.object), n.property);
        if (t !== undefined) n.fieldTypeEnc = t;
      };
      visit(body);
    }
  }
}
