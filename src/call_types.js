import { returnShapes, mergeShapes, withTailReply, scopeTypesEnc, lambdaLocals, bodied, docReturnShapes, ownCallShapes } from './return_shapes.js';
import { buildTypeTable } from './codegen/type_table.js';
import { isUnion, isInstance, ownNames, isShape, isNamedEntries, intern, isFn, fnSignature, unionOf } from './type_enc.js';
import { inferType, ANY_LIST } from './type_infer.js';
import { receiverClassesBy, classEncIn } from './receiver_classes.js';
import { markSendOperands, isSendOperand } from './codegen/send_operands.js';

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

// The type of a call to a function of this actor, or of one enclosing it
// (src/outer_reads.js marks those `outerFnCall`), when that function has one
// return of one value with a known type: `f()` of `f = () -> 16` is an Integer.
// Kept on a call that is an operand (`resultTypeEnc`, encoded) for inference
// (src/type_infer.js), so `x Integer = f() + #f()`
// is Integer arithmetic on every target.

const BUILT_IN_METHODS = new Set(['TextMethodExpr', 'ListMethodExpr', 'BlobMethodExpr', 'GraphemeTextMethodExpr', 'MathMethodExpr']);

// An actor's names its functions read: its params, and its cells.
const cellTypes = (actor) => new Map([
  ...(actor.initParams || []).filter(p => p?.name && p.typeEnc !== undefined).map(p => [p.name, p.typeEnc]),
  ...(actor.stateVarDecls || []).filter(d => d.name && d.typeNameEnc !== undefined).map(d => [d.name, d.typeNameEnc]),
]);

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
  // A class by its encoded type (a public one's is \`:C\`, its name \`C__pub\` here).
  const byEnc = new Map(ast.actors.filter(a => a.name).map(a => [classEncIn(ast, a.name), a]));
  const resultOf = new Map();
  const typeOf = (actor, name) => {
    const key = `${actor.name ?? ''}\u0000${name}`;
    if (resultOf.has(key)) return resultOf.get(key);
    resultOf.set(key, undefined); // a recursive call doesn't type itself
    const fns = (actor.functions || []).filter(f => f.name === name);
    // Its actor's cells are in scope: \`@get = () -> n\` replies \`n\`'s type. A function it
    // inherits replies as its parent's does.
    let type = fns.length === 1 ? soleReplyType(fns[0], cellTypes(actor)) : undefined;
    if (!fns.length) {
      for (const st of actor.supertypes || []) {
        const parent = byName.get(st.supertype);
        type = parent ? typeOf(parent, name) : undefined;
        if (type !== undefined) break;
      }
    }
    resultOf.set(key, type);
    return type;
  };
  // A call on an actor of one of the file's classes (`k.n()`, `k` bound by `k = K()`,
  // typed with the class, or a cell of it; or \`K().n()\`), as an operand, replied or bound,
  // types as that class's function does: an unannotated bind of it takes that type.
  const classOfType = (t) => {
    if (!isInstance(t)) return null;
    if (byEnc.has(t)) return byEnc.get(t);
    const names = ownNames(t);
    return names?.length === 1 ? byName.get(names[0]) ?? null : null;
  };
  // A name's classes, by its type (receiverClassesBy: a union's members'), or a construction's.
  const classesOfType = (t) => receiverClassesBy(t, classOfType);
  const classOfValue = (v) => (v?.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier' && byName.get(v.callee.name)?.name ? byName.get(v.callee.name) : null);
  const actorsBound = (actor, fn) => {
    const env = new Map();
    const bind = (name, ks) => { if (ks.length) env.set(name, ks); };
    for (const c of actor.stateVarDecls || []) bind(c.name, classesOfType(c.typeNameEnc));
    for (const p of [...(actor.initParams || []), ...(fn?.params || [])]) bind(p.name, classesOfType(p.typeEnc));
    const scan = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(scan); return; }
      // A lambda's param typed with a class (\`(l L) -> { l.name() }\`).
      if (n.type === 'Function') for (const p of n.params || []) bind(p.name, classesOfType(p?.typeEnc));
      if ((n.type === 'Assign' || n.type === 'TypedAssign') && n.name) {
        const ks = classesOfType(n.typeNameEnc);
        bind(n.name, ks.length ? ks : [classOfValue(n.value)].filter(Boolean));
      }
      for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
    };
    scan(fn?.body ?? actor.constructorBody);
    return env;
  };
  const markSends = (actor, fn) => {
    const env = actorsBound(actor, fn);
    // The names typed with a declared type, by its declaration: a cell or a constant, a param, a
    // typed bind, a bind of a construction of it.
    const typed_ = new Map();
    const declOf = (enc) => {
      const names = ownNames(enc);
      return names ? (ast.types || []).find(t => t.name === names.join('::')) ?? null : null;
    };
    for (const c of actor.stateVarDecls || []) { const d = declOf(c.typeNameEnc); if (d) typed_.set(c.name, d); }
    for (const p of [...(actor.initParams || []), ...(fn?.params || [])]) { const d = declOf(p?.typeEnc); if (d) typed_.set(p.name, d); }
    const scanTyped = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(scanTyped); return; }
      if ((n.type === 'TypedAssign' || n.type === 'Assign') && n.name) {
        const d = declOf(n.typeNameEnc ?? (n.value?.type === 'TypeConstruction' ? n.value.typeNameEnc : undefined));
        if (d) typed_.set(n.name, d);
      }
      for (const v of Object.values(n)) if (v && typeof v === 'object') scanTyped(v);
    };
    scanTyped(fn?.body ?? actor.constructorBody);
    const refFieldReply = (o, method) => {
      const decl = (o?.type === 'Identifier' || o?.type === 'RefRead') ? typed_.get(o.name) : null;
      const f = decl?.fields?.find(ff => ff.name === method) ?? decl?.fields?.find(ff => ff.name === method.replace(/!$/, ''));
      const re = isFn(f?.paramTypeEnc) ? fnSignature(f.paramTypeEnc)?.re : null;
      return Array.isArray(re) && re.length === 1 && !isNamedEntries(re[0]) && !isUnion(re) ? re[0] : undefined;
    };
    // A send a reply returns (\`return r: b.one()\`) or a bind holds (\`s = b.one()\`) is typed as
    // an operand is: its reply's tag.
    const replied = new WeakSet();
    const findReplies = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(findReplies); return; }
      if (n.type === 'Reply' || n.type === 'Return') for (const f of n.fields || []) for (const v of [f?.expr, f?.value]) if (v?.type === 'DotCallExpr') replied.add(v);
      if (n.type === 'Assign' && n.value?.type === 'DotCallExpr') replied.add(n.value);
      // A function's value, or a lambda's (\`@name = { peer.label() }\`): its reply.
      if (n.type === 'ImplicitReturn' && n.expr?.type === 'DotCallExpr') replied.add(n.expr);
      for (const v of Object.values(n)) if (v && typeof v === 'object') findReplies(v);
    };
    findReplies(fn?.body ?? actor.constructorBody);
    const last = Array.isArray(fn?.body) ? fn.body.at(-1) : null;
    if (last?.type === 'ExprStatement' && last.expr?.type === 'DotCallExpr') replied.add(last.expr);
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      for (const v of Object.values(n)) if (v && typeof v === 'object') visit(v);
      // A List of anything is refined, when a later round knows its element.
      if (n.type !== 'DotCallExpr' || (n.resultTypeEnc !== undefined && n.resultTypeEnc !== ANY_LIST) || !(isSendOperand(n) || replied.has(n))) return;
      const o = n.object;
      // An outer name (`class`, a cell of an enclosing actor) carries the actor it names;
      // a construction (`K().n()`), the class it makes.
      const classes = (o?.type === 'Identifier' || o?.type === 'RefRead') ? env.get(o.name) ?? [byName.get(o.outerTypeEnc)].filter(Boolean) : [classOfValue(o)].filter(Boolean);
      // A value of a declared type whose field holds a function (\`r.f()\`, \`f: () -> (Integer)\`):
      // the field's one reply.
      if (!classes.length) {
        const t = refFieldReply(o, n.method);
        if (t !== undefined && t !== n.resultTypeEnc) { n.resultTypeEnc = t; typed++; }
        return;
      }
      // On a union's: each class's reply, one type where they agree, their union where they differ.
      const each = classes.map(cls => typeOf(cls, '@' + n.method) ?? typeOf(cls, n.method));
      const t = each.includes(undefined) ? undefined : each.every(x => x === each[0]) ? each[0] : intern(unionOf(each));
      if (t !== undefined && t !== n.resultTypeEnc) { n.resultTypeEnc = t; typed++; changing = n; }
    };
    visit(fn?.body ?? actor.constructorBody);
  };
  markSendOperands(ast);
  // A send typed can type the function it's in, and so a send to that function in an actor
  // already gone over (\`l.name()\`, \`L\`'s \`@name\` replying \`peer.label()\`): again until none is.
  // Each round that types a send types at least one function more by it, so a chain is no
  // longer than the functions there are: past that, a type is flipping, and it's the compiler's
  // fault, said naming the send.
  let typed;
  let changing = null;
  const bound = ast.actors.reduce((k, a) => k + (a.functions || []).length + 1, 1);
  let rounds = 0;
  do {
    if (++rounds > bound) {
      const at = changing?.loc?.line !== undefined ? ` (line ${changing.loc.line})` : '';
      throw new Error(`internal: call types didn't settle after ${bound} rounds; '${changing?.object?.name ?? '…'}.${changing?.method}()'${at} still changes`);
    }
    typed = 0;
    resultOf.clear();
    for (const actor of ast.actors) {
      for (const fn of actor.functions || []) markSends(actor, fn);
      markSends(actor, null);
    }
  } while (typed > 0);
  resultOf.clear();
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
      } else if (node.type === 'ListLiteral') {
        // A List's element (`[f(), 3]`): the reply read as its type, so the List is typed by it.
        for (const e of node.elements || []) visit(e, true);
      } else if (BUILT_IN_METHODS.has(node.type)) {
        // A built-in method's arg (`List.size(f())`): the reply read as its type.
        for (const a of node.args || []) visit(a, true);
      } else if (node.type === 'Function' && node.body?.at(-1)?.type === 'ImplicitReturn') {
        // A lambda's value (\`(s) -> { named(s) }\`): the reply read as its type.
        const tail = node.body.at(-1);
        for (const [k, v] of Object.entries(node)) if (k !== 'body' && v && typeof v === 'object') visit(v);
        node.body.slice(0, -1).forEach(n => visit(n));
        for (const [k, v] of Object.entries(tail)) if (k !== 'expr' && v && typeof v === 'object') visit(v);
        visit(tail.expr, true);
      } else if (node.type === 'DotCallExpr') {
        // A send's arg (`Log.note(#shout("up"))`): the reply goes out as its value, typed.
        for (const [k, v] of Object.entries(node)) {
          if (k === 'args') for (const a of v || []) { if (a?.expr) visit(a.expr, true); else visit(a, true); }
          else if (v && typeof v === 'object') visit(v);
        }
      } else for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v, arith);
      // A read of a type's constant (src/type_namespaces.js) is its value wherever it stands, as a
      // cell's read is.
      if ((!operand && !node.constantRead) || node.type !== 'FunctionCallExpr' || node.callee?.type !== 'Identifier' || node.resultTypeEnc !== undefined) return;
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
      // A function's value (\`@b = { @a }\`) is its reply: the call read as its type.
      const tail = Array.isArray(fn.body) ? fn.body.at(-1) : null;
      if (tail?.type === 'ImplicitReturn' && !tail.typeName && tail.typeNameEnc === undefined) {
        fn.body.slice(0, -1).forEach(n => visit(n));
        for (const [k, v] of Object.entries(tail)) if (k !== 'expr' && v && typeof v === 'object') visit(v);
        const before = tail.expr?.resultTypeEnc;
        visit(tail.expr, true);
        // Typed here, as a function's value: a target that takes the call's reply as it comes
        // (rust's own-call Value) still does.
        if (before === undefined && tail.expr?.resultTypeEnc !== undefined) tail.expr.typedAsTail = true;
      } else visit(fn.body);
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
  // An anonymous shape's named entries, its trailing object.
  const namedOf = (enc) => (isShape(enc) && isNamedEntries(enc.at(-1)) ? enc.at(-1) : null);
  const byName = new Map((ast.actors || []).map(a => [a.name ?? null, a]));
  const fieldOf = (enc, name) => {
    if (isShape(enc)) return namedOf(enc)?.[name];
    // An instance of one of the file's classes: a cell it publishes (`@es`, read `b.es`) is
    // its getter's reply, the cell's type; a constructor param it publishes (`@label: Text`), the
    // param's.
    if (isInstance(enc)) {
      const names = ownNames(enc);
      const cls = names?.length === 1 ? byName.get(names[0]) : null;
      const param = (cls?.initParams || []).find(p => p.accessor === name);
      if (param) return param.typeEnc;
      return cls && (cls.functions || []).some(f => f.name === '@' + name && f.cellGetter) ? ownCallType(cls, '@' + name) : undefined;
    }
    const f = table.get(enc)?.fields?.find(x => x.name === name);
    return f && !(f.optional && f.defaultValue === undefined) ? f.paramTypeEnc : undefined;
  };
  for (const actor of ast.actors || []) {
    // Its cells, and a class's constructor params, which its functions read as cells.
    const cells = new Map((actor.stateVarDecls || []).filter(d => typeof d.name === 'string').map(d => [d.name, d.typeNameEnc]));
    for (const p of actor.initParams || []) if (p?.name && p.typeEnc !== undefined && !cells.has(p.name)) cells.set(p.name, p.typeEnc);
    const bodies = [...(actor.functions || []).map(f => ({ body: f.body, params: f.params || [] })), { body: actor.initBody, params: actor.initParams || [] }];
    for (const { body, params } of bodies) {
      const env = new Map(cells);
      for (const p of params) if (p?.name && p.typeEnc !== undefined) env.set(p.name, p.typeEnc);
      const scan = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(scan); return; }
        if ((n.type === 'TypedAssign' || n.type === 'RefDecl') && typeof n.name === 'string' && n.typeNameEnc !== undefined) env.set(n.name, n.typeNameEnc);
        // A bind with no type written, of a value whose type is known.
        if (n.type === 'Assign' && typeof n.name === 'string' && !env.has(n.name)) { const t = inferType(n.value, env); if (t !== undefined) env.set(n.name, t); }
        // A destructure's typed items (a List's: its element, or the List).
        if (n.type === 'DestructureAssign' || n.type === 'ListDestructure') for (const it of n.pattern || []) if (typeof it?.name === 'string' && it.typeEnc !== undefined && !env.has(it.name)) env.set(it.name, it.typeEnc);
        // A lambda's typed param (\`(c Column) -> { c.slug }\`).
        if (n.type === 'Function') for (const p of n.params || []) if (p?.name && p.typeEnc !== undefined) env.set(p.name, p.typeEnc);
        for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
      };
      scan(body);
      // A value read as a type (\`(v as Column).slug\`) is of that type.
      const typeOf = (o) => o?.attestedAsEnc !== undefined ? o.attestedAsEnc
        : (o?.type === 'Identifier' || o?.type === 'RefRead') ? env.get(o.name) : o?.type === 'DotAccessExpr' ? o.fieldTypeEnc
        : o?.type === 'FunctionCallExpr' || o?.type === 'DotCallExpr' ? o.resultTypeEnc ?? o.valueTypeEnc ?? inferType(o, env)
        : o?.type === 'TypeConstruction' ? inferType(o, env) : undefined;
      const visit = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(visit); return; }
        for (const v of Object.values(n)) if (v && typeof v === 'object') visit(v);
        // A destructure of a value of a known type: each untyped item is its field's type.
        if (n.type === 'DestructureAssign' && Array.isArray(n.pattern)) {
          const decl = table.get(typeOf(n.source) ?? n.source?.typeNameEnc);
          // Of an own function's reply of one shape (\`a, :d = pair(n)\`): each item, its slot's.
          const own = !decl && n.source?.type === 'FunctionCallExpr' && n.source.callee?.type === 'Identifier' && !n.source.outerFnCall
            ? (actor.functions || []).filter(f => f.name === n.source.callee.name) : [];
          if (own.length === 1) {
            const { alternatives, orSelf, opaque } = returnShapes(withTailReply(bodied(own[0])), cellTypes(actor));
            const slots = alternatives.length === 1 && !orSelf && !opaque ? alternatives[0] : null;
            const positional = slots ? slots.filter(x => !x.name) : [];
            for (const item of slots ? n.pattern : []) {
              if (!item || item.discard || item.spread || item.rest || item.typeEnc !== undefined) continue;
              const slot = item.positional ? positional[item.idx] : slots.find(x => x.name === (item.key ?? item.name));
              const t = slot?.typeEnc;
              if (t === undefined || t === 'Anything' || isUnion(t)) continue;
              item.typeEnc = t;
              if (typeof item.name === 'string') env.set(item.name, t);
            }
          }
          // Of a value of a shape (\`o (Integer, k: Text)\`, encoded \`['Integer', {k: 'Text'}]\`): each
          // item, its entry's type.
          const shape = typeOf(n.source) ?? n.source?.typeNameEnc;
          if (!decl && Array.isArray(shape) && !(typeof shape[0] === 'string' && shape[0].startsWith('%'))) {
            const last = shape[shape.length - 1];
            const namedTys = last !== null && typeof last === 'object' && !Array.isArray(last) ? last : {};
            const positional = namedTys === last ? shape.slice(0, -1) : shape;
            for (const item of n.pattern) {
              if (!item || item.discard || item.spread || item.rest || item.typeEnc !== undefined) continue;
              const t = item.positional ? positional[item.idx] : namedTys[item.key ?? item.name];
              if (t === undefined || t === 'Anything' || isUnion(t)) continue;
              item.typeEnc = t;
              if (typeof item.name === 'string') env.set(item.name, t);
            }
          }
          if (decl) {
            const positional = (decl.fields || []).filter(f => !f.named);
            for (const item of n.pattern) {
              if (!item || item.discard || item.spread || item.typeEnc !== undefined) continue;
              const f = item.positional ? positional[item.idx] : (decl.fields || []).find(x => x.name === (item.key ?? item.name));
              if (f && !(f.optional && f.defaultValue === undefined) && f.paramTypeEnc !== undefined) {
                item.typeEnc = f.paramTypeEnc;
                if (typeof item.name === 'string') env.set(item.name, f.paramTypeEnc);
              }
            }
          }
          return;
        }
        if (n.type !== 'DotAccessExpr' || n.fieldTypeEnc !== undefined || typeof n.property !== 'string') return;
        const recv = typeOf(n.object);
        // A field of a tuple is read from its named part, as the targets hold it.
        if (isShape(recv) || recv === 'Tuple') n.ofTuple = true;
        const t = fieldOf(recv, n.property);
        if (t !== undefined) n.fieldTypeEnc = t;
      };
      visit(body);
    }
  }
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
  // A class's cells, and the values its block binds with a type (`seen Integer = …`).
  const classScope = (cls) => {
    const scope = cellTypes(cls);
    for (const st of cls.initBody || []) if (st?.type === 'TypedAssign' && typeof st.name === 'string' && st.typeNameEnc !== undefined && !scope.has(st.name)) scope.set(st.name, st.typeNameEnc);
    return scope;
  };
  const known = (t) => t !== undefined && t !== 'Anything' && !isUnion(t);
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
      shape = returnShapes(withTailReply(bodied(fn)), classScope(cls));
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
      return ownCallShapes((name) => (actor.functions || []).filter(f => f.name === name && !f.params?.some(p => p.rest)), within, v, () => classScope(actor), new Set(), (c) => callShape(env, c));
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
      if ((n.type === 'Assign' || n.type === 'TypedAssign' || n.type === 'StateAssign') && typeof n.name === 'string') {
        const ks = classesOfType(n.typeNameEnc);
        bind(n.name, ks.length ? ks : [classOfConstruction(n.value)].filter(Boolean));
        if (n.type === 'TypedAssign' && n.typeNameEnc === 'Tuple') objects.set(n.name, n.value);
      }
      for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v);
    };
    for (const st of actor.initBody || []) scan(st);
    scan(fn.body);
    for (const r of replies(fn.body)) {
      if (isForward(r) && objects.has(r.fields[0].name)) out.set(r, fieldsOf(callShape(env, objects.get(r.fields[0].name), actor, fn)));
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
// reply is tagged with them as a function's is (notes/untyped-messages-are-suspect-2026-11-27.md).
// `cells`: the types of its actor's cells, in scope in its body. Null when not known.
export function replyFieldsOf(fn, cells = new Map()) {
  if (!fn || fn.params?.some(p => p.rest)) return null;
  const scope = new Map(cells);
  for (const p of fn.params || []) if (p?.name && p.typeEnc !== undefined) scope.set(p.name, p.typeEnc);
  const { alternatives, orSelf, opaque } = returnShapes(withTailReply(bodied(fn)), scope);
  if (orSelf || opaque || alternatives.length !== 1) return null;
  const [only] = alternatives;
  if (!only.length || !only.every(x => x.typeEnc !== undefined && x.typeEnc !== 'Anything' && !isUnion(x.typeEnc))) return null;
  return only.map(x => (x.name ? { key: x.name, typeEnc: x.typeEnc } : { positional: true, typeEnc: x.typeEnc }));
}
