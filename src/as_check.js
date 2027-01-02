import { receiverClassesBy, classEncIn } from './receiver_classes.js';
import { isShapeEnc, allTuples, typedTy, slotTy, nameTy, valueTy, bindTy } from './shape_holds.js';
import { wireDefault } from './type_defaults.js';
// `as T` renders a value as T or fails. This pass runs last in validate and turns
// every `as` that the compiler can't settle into an `AsExpr`, which each backend
// emits as a call to its `as` runtime. It also adds that check to typed binds of
// remote replies, whose docs are only claims. See notes/session-2026-11-01-as-renders-or-fails.md.
import { oneTy, isDataType } from './type_infer.js';
import { typed } from './typing.js';
import { Binding, declare, point, copyBind } from './names.js';
import { typedReplyShapes, lambdaLocals } from './return_shapes.js';
import { members, isUnion, isList, isMap, listElement, ofAnything, isFn, isInstance, isNamedEntries, ownPath, intern } from './type_enc.js';
import { typeShown } from './type_shown.js';
import { shownExpr } from './type_value_reads.js';
import { buildTypeTable } from './codegen/type_table.js';
import { declaredBind, undeclaredBind } from './ast.js';

// A name's: its binding's, or for a name the lowering binds itself (no binding), its scope's.
const nameIn = (e, env) => (e.binding ? nameTy(e) : env.get(e.name));

// Types here are encoded (src/type_enc.js).

const SCALARS = new Set(['Integer', 'Text', 'Boolean', 'Float', 'Decimal', 'Blob']);
const NUMBERS = new Set(['Integer', 'Float', 'Decimal']);
const RENDERS = {
  Integer: NUMBERS, Float: NUMBERS, Decimal: NUMBERS,
  Text: new Set(['Text', 'Blob']), Blob: new Set(['Text', 'Blob']),
  Boolean: new Set(['Boolean']), null: new Set(['null']),
};
const BUILT_IN_METHODS = new Set(['TextMethodExpr', 'ListMethodExpr', 'BlobMethodExpr', 'GraphemeTextMethodExpr', 'MathMethodExpr']);
const CALLS = new Set(['FunctionCallExpr', 'DotCallExpr', 'DotAccessExpr', 'IfExpr', 'CatchExpr']);

// What the runtime checks against: a scalar's name, { u } for a union, { l } for
// a list, { t, f } for a Type. Null when there's nothing to check: a class has no
// shape, and a function type or a name this file doesn't declare can't be judged.
// `typeDecls` is keyed by a type's address, its encoding.
export function asDescriptor(t, typeDecls, seen = new Set()) {
  if (t === undefined || isFn(t)) return null;
  if (isUnion(t)) {
    const us = members(t).map(m => asDescriptor(m, typeDecls, seen));
    return us.includes(null) ? null : { u: us };
  }
  if (t === null) return 'null';
  if (SCALARS.has(t)) return t;
  if (isList(t)) {
    const element = listElement(t);
    return { l: ofAnything(t) ? null : asDescriptor(element, typeDecls, seen) };
  }
  const decl = typeDecls.get(t);
  if (!decl || seen.has(t)) return null;
  const inner = new Set(seen).add(t);
  // An optional field's default, in its wire form, as a fourth entry (src/type_defaults.js).
  return { t: decl.key ?? decl.name, f: (decl.fields || []).map(f => {
    const d = wireDefault(f);
    return [f.name, asDescriptor(f.paramTypeEnc, typeDecls, inner), !!f.optional, ...(d ? [d.value] : [])];
  }) };
}

// Whether a type says anything: neither unknown nor holding `Anything`.
const mentionsAnything = (t) => t === 'Anything' || (Array.isArray(t) ? t.some(mentionsAnything)
  : t && typeof t === 'object' ? Object.values(t).some(mentionsAnything) : false);
const known = (s) => s !== undefined && !mentionsAnything(s);

function covers(t, s) {
  if (!known(s)) return false;
  const want = members(t);
  return members(s).every(m => want.includes(m));
}

const rendersAs = (s) => RENDERS[s === null ? 'null' : s];

function checkRenderable(t, s, expr, typeDecls) {
  if (!known(s) || isUnion(s)) return;
  const want = members(t);
  const list = isList(s);
  const judgeable = (m) => SCALARS.has(m) || m === null || typeDecls.has(m);
  if (!want.every(judgeable) && !(list && want.every(m => SCALARS.has(m)))) return;
  const renders = (m) => {
    if (typeof s === 'string' || s === null) {
      if (rendersAs(s)) return rendersAs(s).has(m === null ? 'null' : m);
    }
    if (list) return false;
    return typeDecls.has(s) ? typeDecls.has(m) : true;
  };
  const fractional = (expr?.type === 'FloatLiteral' || expr?.type === 'DecimalLiteral')
    && Number(expr.value) % 1 !== 0 && want.length === 1 && want[0] === 'Integer';
  if (fractional || !want.some(renders)) {
    throw new Error(`Cannot render ${typeShown(s)} as ${typeShown(t)} — no such rendering, so this 'as' can only fail`);
  }
}

// `x as { iface }` and `x as (params) -> *{ iface }` render x as an actor: a
// value (a scalar, a list, a Type) has no such rendering.
function checkActorRenderable(s, typeDecls) {
  const t = valueTy(s.ref);
  if (!known(t)) return;
  const value = (m) => SCALARS.has(m) || m === null || isList(m) || typeDecls.has(m);
  if (members(t).every(value)) {
    throw new Error(`Cannot render ${typeShown(t)} as an actor — no such rendering, so this 'as' can only fail`);
  }
}

export function lowerAs(ast) {
  const typeDecls = new Map([...buildTypeTable(ast).values()].map(e => [e.key, e]));
  // A class of this file, as a type: an instance of it.
  const ownInstance = (t) => isInstance(t) && !!ownPath(t);
  for (const a of ast.actors || []) {
    for (const s of a.constructorBody || []) if (s.type === 'ServiceCoercion') checkActorRenderable(s, typeDecls);
  }
  const classes = new Set((ast.actors || []).filter(a => a.name).map(a => a.name));
  const deps = new Set((ast.dependencies || []).filter(d => d.type !== 'FileParam').map(d => d.name));
  const members_ = new Set((ast.dependencies || []).flatMap(d => (d.destructures || []).map(m => m.local || m.alias || m.name || m)));
  // An instance of a class here or of a dependency's (\`f = mk()\`, mk replying a \`File\`).
  const heldActor = (t) => isInstance(t) || !!ast.dependencyTypes?.has(t);
  const mayHoldActor = (t) => t !== undefined && t !== null && members(t).some(m => heldActor(m) || m === 'Actor');
  const actorish = new Set();
  const localChildren = new Set();
  let seq = 0;

  const isCtorCall = (e) => e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier'
    && (classes.has(e.callee.name) || deps.has(e.callee.name) || e.callee.name === 'class');
  const isActorSource = (e) => isCtorCall(e) || (e?.type === 'Identifier' && (deps.has(e.name) || actorish.has(e.name)));
  // A call to a function of this actor (or one it's in) is a message too: its reply
  // comes back in its wire form, to be read into the bind's type.
  const ownFns = new Set((ast.actors || []).flatMap(a => (a.functions || []).map(f => f.name)).filter(n => typeof n === 'string'));
  const isRemoteCall = (e) => e?.type === 'DotCallExpr' || e?.type === 'DotAccessExpr'
    || (e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && (members_.has(e.callee.name) || ownFns.has(e.callee.name)));

  // The names that hold an actor: an actor's own (its cells, its blocks') everywhere, and a
  // function's binds in that function only (\`visit\` scopes them), where a bind of another value
  // shadows an outer one of the name.
  const collectActors = (node, inFunctions = false) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => collectActors(n, inFunctions)); return; }
    const bind = (node.type === 'Assign' || node.type === 'RefDecl') && typeof node.name === 'string';
    const ctor = bind && isCtorCall(node.value);
    if (ctor) actorish.add(node.name);
    // An instance of a class here, by the bind's type written, or by its value's: a call replying one
    // (\`fb = mk()\`, src/call_types.js).
    const instance = bind && heldActor(typedTy(node) ?? valueTy(node.value));
    if (instance) actorish.add(node.name);
    const child = node.name && node.value?.type === 'FunctionCallExpr' && (classes.has(node.value.callee?.name) || node.value.callee?.name === 'class');
    if (child) localChildren.add(node.name);
    if (instance) localChildren.add(node.name);
    if (inFunctions && bind && !ctor && !child && !instance) { actorish.delete(node.name); localChildren.delete(node.name); }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'type' || !v || typeof v !== 'object') continue;
      // A function's body is collected when it's visited.
      if (k === 'functions' && !inFunctions) continue;
      collectActors(v, inFunctions);
    }
  };
  // A function's names, over the actors', while it's visited.
  const inFunction = (fn, run) => {
    const saved = [new Set(actorish), new Set(localChildren)];
    collectActors(fn.body, true);
    try { run(); } finally {
      actorish.clear(); localChildren.clear();
      for (const n of saved[0]) actorish.add(n);
      for (const n of saved[1]) localChildren.add(n);
    }
  };

  // Each node made here holds its type (src/typing.js, \`typed\`): an \`as\` the type it reads
  // into, a local it binds the type it's bound as.
  const asExpr = (expr, t, desc) => typed({ type: 'AsExpr', expr, typeNameEnc: t, desc }, t);
  // An actor asked for t (\`$as\`), its reply then checked against \`desc\` (null: taken as it
  // comes). \`ask\`: 'actor' where the value is one; 'either' where it may be (an \`Anything\`),
  // asked when it is, checked when it isn't. Only a bind's whole value.
  const askedAs = (expr, t, desc, ask) => typed({ type: 'AsExpr', expr, typeNameEnc: t, desc, ask }, t);
  const localTypes = new Map();
  // Each local it binds is bound as any name is (src/names.js): the bind declares it, a read of it
  // points to it, its type the bind's.
  const locals = new Map();
  const bindLocal = (node, t) => { const b = new Binding('value', node.name, node); b.ty = t; locals.set(node.name, b); declare(node, b); return node; };
  // A bind it makes, typed \`t\`: \`declared\`, so an actor is asked for it, unless nothing wrote that
  // type (\`written\` false: a destructure's item typed by its slot).
  const typedAssign = (name, t, value, written = true) => { localTypes.set(name, t); return bindLocal({ type: 'Assign', ...(written && { declared: true }), name, typeNameEnc: t, value }, t); };
  // A bind the source wrote, lowered here and typed from its value: its own binding, the one its
  // reads point to, typed \`t\`.
  const inferredAssign = (src, b, t, value) => {
    const node = { type: 'Assign', name: src.name, typeNameEnc: t, value, ...(src.loc && { loc: src.loc }) };
    const own = b ?? new Binding('value', src.name, node);
    own.ty = t;
    declare(node, own);
    return node;
  };
  const assign = (name, value) => { localTypes.set(name, value?.ty); return bindLocal({ type: 'Assign', name, value }, value?.ty); };
  // A read of a name bound already, pointing to its binding as a read the source wrote would.
  const nameRead = (name, binding, ty = binding?.ty) => { const n = typed({ type: 'Identifier', name }, ty); point(n, binding); return n; };
  const local = (name) => { const n = typed({ type: 'Identifier', name }, localTypes.get(name)); point(n, locals.get(name)); return n; };
  // A reply held whole, a tuple: its slots' types, by its source's shape; one replying \`Anything\` gives
  // one \`Anything\` (notes/a-send-needs-a-shape-2026-12-29.md). A send with no shape is refused first.
  const wholeTy = (t) => {
    if (t === undefined) throw new Error('internal: a reply held whole reached the as-checks with no type');
    return isShapeEnc(t) ? t : intern([t]);
  };
  // A local, so a cell's sigil (\`@o *Integer = f()\`) is no part of its name.
  const raw = (name) => `asraw${++seq}_${name.replace(/^[@#]/, '')}`;

  // What a name read holds, for a typed bind of it (\`n T = c\`): an actor ('actor'), maybe one
  // ('either', a name typed \`Anything\`), or a value (null). Bound to a type it has already, or to
  // \`Anything\`, it's bound as it is (null).
  const holderOf = (e, t, env) => {
    if ((e?.type !== 'Identifier' && e?.type !== 'RefRead') || members_.has(e.name)) return null;
    if (t === undefined || t === 'Anything' || isShapeEnc(t)) return null;
    const held = localTypes.get(e.name) ?? e.ty ?? env.get(e.name) ?? actorCells.get(e.name);
    if (held !== undefined && held !== 'Anything' && covers(t, held)) return null;
    // \`Actor\` holds any actor as it is.
    if (t === 'Actor' && (heldActor(held) || held === 'Actor' || isActorSource(e) || localChildren.has(e.name))) return null;
    // A union with an actor among its members (\`One | Text\`): asked when the value is one as it runs.
    if (isUnion(held) && mayHoldActor(held) && !members(held).every(m => m === null || heldActor(m) || m === 'Actor')) return 'either';
    if (isActorSource(e) || localChildren.has(e.name) || heldActor(held) || held === 'Actor' || !!ast.remoteClassNames?.has(held)) return 'actor';
    return held === 'Anything' && e.type === 'Identifier' ? 'either' : null;
  };

  // The check a value needs against t: null when it's settled at compile time.
  const descFor = (t, expr) => {
    // Null is no \`Anything\`: \`Anything?\` holds it.
    if (t === 'Anything' && !isRemoteCall(expr) && valueTy(expr) === null) {
      throw new Error("Cannot render null as Anything — no such rendering, so this 'as' can only fail");
    }
    // \`Anything\` holds any value but null: checked where the value may be null.
    if (t === 'Anything') {
      const s = isRemoteCall(expr) ? undefined : valueTy(expr);
      return s !== undefined && s !== 'Anything' && !members(s).includes(null) ? null : 'Anything';
    }
    if (t === undefined || isShapeEnc(t)) return null;
    const desc = asDescriptor(t, typeDecls);
    if (desc === null) return null;
    if (isActorSource(expr)) return desc;
    const s = valueTy(expr);
    if (!isRemoteCall(expr)) checkRenderable(t, s, expr, typeDecls);
    return covers(t, s) && !isRemoteCall(expr) ? null : desc;
  };

  // A Type can come back as the whole reply (`return x: 1, y: 2`), so its check
  // reads every field; an actor still has to be asked for T.
  const onLocalChild = (e) => e?.object && (e.object.type === 'FunctionCallExpr' ? classes.has(e.object.callee?.name) : localChildren.has(e.object.name));
  // An own function's reply is its one value, as the bind types it.
  const ownCall = (e) => e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && ownFns.has(e.callee.name) && !members_.has(e.callee.name);
  // A call through a name holding a function value (a local lambda, a param, a capture): it gives
  // back its whole reply, as an own function's call does.
  const fnValueCall = (e) => e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && !ownFns.has(e.callee.name)
    && !members_.has(e.callee.name) && !isCtorCall(e) && isFn(valueTy(e.callee));
  // A call to a file this one uses (`Model.ticket(slug)`).
  const depCall = (e) => e?.type === 'DotCallExpr' && e.object?.type === 'Identifier' && deps.has(e.object.name);
  // A call on an instance, or a read of one, left where it stands (a short-circuit's right operand:
  // builtinReads): its reply, read into its type. A dependency's comes as its type's tag (\`replyAs\`).
  const instanceRead = (e) => (e?.type === 'DotCallExpr' || e?.type === 'DotAccessExpr') && onActor(e)
    && !(e.object?.type === 'Identifier' && deps.has(e.object.name));
  const rawType = (t, desc, expr) => (desc?.t && isRemoteCall(expr) && !onLocalChild(expr) && !ownCall(expr) ? wholeTy(expr.ty) : t);

  // An `as` on a value in statement position: anything that needs a typed bind's
  // machinery (a call, an actor) binds first, then the check reads the local.
  const checked = (expr, t, desc, pre, env) => {
    const ask = holderOf(expr, t, env);
    if (ask !== null) {
      const name = raw('v');
      pre.push(typedAssign(name, t, askedAs(expr, t, desc, ask)));
      return local(name);
    }
    if (!CALLS.has(expr.type) && !isActorSource(expr)) return asExpr(expr, t, desc);
    const name = raw('v');
    pre.push(typedAssign(name, rawType(t, desc, expr), expr));
    return asExpr(local(name), t, desc);
  };

  // A call on an actor has to wait for its reply, which only a bind does. A sole
  // call forwards the whole reply, so `return b.m()` means `r = b.m() as Tuple; return r`.
  const actorRef = (o) => (o?.type === 'Identifier' || o?.type === 'RefRead')
    && (deps.has(o.name) || actorish.has(o.name) || localChildren.has(o.name));
  const onActor = (e) => (e?.type === 'DotCallExpr' || e?.type === 'DotAccessExpr')
    && (isCtorCall(e.object) || actorRef(e.object) || onActor(e.object));
  const isMemberCall = (e) => e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && members_.has(e.callee.name);
  // Nothing says what an untyped param holds, so a call on it may be a call on an actor.
  // A param typed as a class, here or in another file, or as \`Actor\`, certainly is; so is a call
  // replying an instance (\`mk().get()\`).
  const onUntyped = (e, env) => {
    if (e?.type !== 'DotCallExpr') return false;
    const o = e.object;
    if (o?.type === 'FunctionCallExpr') return isInstance(valueTy(o));
    if (o?.type !== 'Identifier' || (!o.binding && !env.has(o.name))) return false;
    const t = nameIn(o, env);
    // Of a union, a member that may be an actor (\`c Counter | null\`: null dropped, receiverClassesBy).
    const actorMember = (m) => (m === 'Anything' || m === 'Actor' || isInstance(m) || ast.remoteClassNames?.has(m) ? m : null);
    return t === undefined || receiverClassesBy(t, actorMember).length > 0;
  };

  // Not in a lambda: its body returns through the call that runs it.
  let lambdaDepth = 0;
  // The lambdas bound to a name (\`w = () -> …\`), a function of their own; and, for the lambda
  // being lowered, whether it's one. A lambda given in a slot (a map's) gives one value.
  const boundLambdas = new WeakSet();
  const boundAt = [];

  // A reply of one call on a function of its own (an own function, a lambda local) forwards the
  // call's whole reply, as one on an actor does (notes/every-name-is-typed-2026-12-08.md). One
  // whose callee replies one positional value on every path replies it as it is; a constructor's
  // value is the instance; a writer's or a silent call's is no reply.
  const fnsNamed = (name) => (ast.actors || []).flatMap(a => (a.functions || []).filter(f => f.name === name));
  const oneValued = (shapes) => !shapes.orSelf && !shapes.opaque && shapes.alternatives.length > 0
    && shapes.alternatives.every(alt => alt.length === 1 && alt[0].name === null);
  const ownForward = (e) => {
    if (e?.type !== 'FunctionCallExpr' || e.callee?.type !== 'Identifier' || isCtorCall(e)
      || /^[A-Z]/.test(e.callee.name) || /[!.]$/.test(e.callee.name) || e.silent || e.launched) return false;
    // Its function: a lambda local, else the actor's own; what it replies, as the typer found it.
    const local = currentFn && Array.isArray(currentFn.body) ? lambdaLocals(currentFn.body).get(e.callee.name) : undefined;
    const fns = local ? [local] : fnsNamed(e.callee.name);
    if (fns.length > 0) return !oneValued(typedReplyShapes(fns));
    // A call through a function value (a param, a local holding one), no function of its own to
    // read: its reply's type says it, several values (one named among them) forwarded whole.
    return isFn(valueTy(e.callee)) && isShapeEnc(e.ty) && !(Array.isArray(e.ty) && e.ty.length === 1 && !isNamedEntries(e.ty[0]));
  };
  let currentFn = null;

  const bindActorCalls = (fields, env, pre) => {
    for (const f of fields) {
      const source = f.expr ?? f.value;
      const sole = fields.length === 1 && f.expr && f.positional !== false;
      const forwards = sole && ownForward(source);
      if (f.typeEnc !== undefined || f.spread || f.selfReturn || !(onActor(source) || isMemberCall(source) || onUntyped(source, env) || forwards)) continue;
      const whole = fields.length === 1 && f.expr && source.type !== 'DotAccessExpr' && !source.method?.endsWith('!');
      // In a lambda bound to a name only a reply of one call is bound (it forwards that call's
      // whole reply), and a call on another actor wherever it stands in the reply, as a handler's
      // is; one given in a slot (a map's) gives its value as it is.
      if (lambdaDepth > 0 && !(boundAt.at(-1) && ((sole && whole) || (source.type === 'DotCallExpr' && onActor(source))))) continue;
      const name = raw('r');
      const wt = wholeTy(source.ty);
      pre.push(whole ? typedAssign(name, wt, source) : assign(name, source));
      env.set(name, whole ? wt : undefined);
      if (whole) {
        delete f.expr;
        delete f.positional;
        delete f.typeEnc;
        Object.assign(f, { spread: true, name, localObject: true });
      } else {
        // The field reads the local, typed as the call's reply or the cell read
        // (src/call_types.js).
        if (f.expr) f.expr = local(name);
        else f.value = local(name);
        const t = oneTy(source);
        if (t !== undefined) f.typeEnc = t;
      }
    }
  };

  // A tail call on an actor is a return, so it binds like one. The body's names are in scope
  // for it: a call on an instance a local holds (\`c = mk()\`, then \`c.get()\`).
  const returnTailCall = (fn, env) => {
    if (lambdaDepth > 0) return;
    const last = fn.body[fn.body.length - 1];
    const expr = last?.type === 'ExprStatement' || (last?.type === 'ImplicitReturn' && last.typeNameEnc === undefined) ? last.expr : null;
    if (!expr || expr.silent || expr.method?.endsWith('.')) return;
    const scope = new Map(env);
    for (const s of fn.body.slice(0, -1)) {
      if (declaredBind(s) || s.type === 'RefDecl') scope.set(s.name, typedTy(s));
      else if (undeclaredBind(s) && typeof s.name === 'string') scope.set(s.name, bindTy(s) ?? valueTy(s.value));
    }
    if (!(onActor(expr) || isMemberCall(expr) || onUntyped(expr, scope) || ownForward(expr))) return;
    if (fn.body.some(s => s.type === 'SilentTerminator' || s.type === 'Reply')) return;
    fn.body[fn.body.length - 1] = { type: 'Reply', fields: [{ positional: true, expr }] };
  };

  // A call, or an \`if\`, that may reply an actor (\`One\`, \`One | Text\`), its value taken as a type of
  // another kind (\`t Text = open(…)\`): the actor is asked for it. A function's, an instance's or
  // another actor's call, and an \`if\` whose branches may give one.
  const ASKS = new Set(['FunctionCallExpr', 'DotCallExpr', 'IfExpr']);
  const asksActor = (e, t) => ASKS.has(e?.type) && !isCtorCall(e) && t !== undefined && t !== 'Anything' && !isShapeEnc(t)
    && ((held) => mayHoldActor(held) && !covers(t, held) && t !== held)(e.ty ?? valueTy(e));
  // Whether the value bound from a call that may reply an actor is wholly one: then it's asked as one.
  const wholly = (e) => heldActor(e.ty ?? valueTy(e));

  const lowerField = (f, env, pre) => {
    if (f.selfReturn || f.spread || f.typeEnc === undefined) return;
    const source = f.expr ?? f.value ?? (f.name ? nameRead(f.name, f.binding)
      : f.sigil ? typed({ type: f.ref ? 'RefRead' : 'Identifier', name: f.sigil }, f.binding?.ty) : null);
    if (!source || source.type === 'StateVar') return;
    const put = (value) => {
      if (f.value !== undefined) f.value = value;
      else if (f.sigil) { f.key = f.sigil; f.value = value; delete f.sigil; delete f.ref; }
      else { f.expr = value; delete f.name; }
    };
    // A call replying an actor, its value typed as another kind (`(n Text) : Text -> open(n)`):
    // the actor bound first, then asked, as a typed bind of the call is.
    if (asksActor(source, f.typeEnc)) {
      const actor = raw('v');
      pre.push(assign(actor, source));
      if (wholly(source)) actorish.add(actor);
      const name = raw('v');
      lowerStatement(typedAssign(name, f.typeEnc, local(actor)), env, pre);
      put(local(name));
      return;
    }
    const desc = descFor(f.typeEnc, source);
    if (desc === null) return;
    put(checked(source, f.typeEnc, desc, pre, env));
  };

  const bindScope = (s, env) => {
    if (declaredBind(s) || s.type === 'RefDecl') env.set(s.name, typedTy(s));
    else if (undeclaredBind(s)) env.set(s.name, bindTy(s) ?? valueTy(s.value));
  };

  // A typed bind's value that is an \`if\`: each branch's tail value takes the bind's check, so a
  // call there (a reply in its wire form) is read into the type as a bind of it is.
  const typedBranches = (ifExpr, t, env) => {
    for (const branch of [ifExpr.then, ifExpr.else]) {
      if (branch?.type === 'IfExpr') { typedBranches(branch, t, env); continue; }
      const body = branch?.body;
      const last = body?.[body.length - 1];
      if (last?.type !== 'ImplicitReturn' || !last.expr) continue;
      if (last.expr.type === 'IfExpr') { typedBranches(last.expr, t, env); continue; }
      const desc = descFor(t, last.expr);
      if (desc === null) continue;
      const pre = [];
      last.expr = checked(last.expr, t, desc, pre, env);
      body.splice(body.length - 1, 0, ...pre);
    }
  };

  // A bind of a data type, written or its binding's: a reply from outside is checked as it.
  const lowerTypedBind = (s, env, out) => {
    const t = typedTy(s) ?? bindTy(s);
    if (s.value?.type === 'IfExpr' && t !== undefined) typedBranches(s.value, t, env);
    const ask = holderOf(s.value, t, env);
    if (ask !== null) {
      const asked = askedAs(s.value, t, asDescriptor(t, typeDecls), ask);
      if (s.type === 'RefDecl') {
        const name = raw(s.name);
        out.push(typedAssign(name, t, asked));
        s.value = local(name);
      } else s.value = asked;
      out.push(s);
      return;
    }
    const claimed = s.value?.attestedAsEnc !== undefined;
    const remote = isRemoteCall(s.value) || isActorSource(s.value);
    if (!s.value || !(claimed || remote)) { out.push(s); return; }
    const desc = descFor(t, s.value);
    if (desc === null) { out.push(s); return; }
    if (!CALLS.has(s.value.type) && !isActorSource(s.value)) {
      s.value = asExpr(s.value, t, desc);
      out.push(s);
      return;
    }
    const name = raw(s.name);
    // The raw value is checked as it's projected, below: it claims nothing itself.
    delete s.value.attestedAsEnc;
    delete s.value.attestedAs;
    if (s.type === 'RefDecl') {
      out.push(typedAssign(name, rawType(t, desc, s.value), s.value));
      s.value = asExpr(local(name), t, desc);
      out.push(s);
      return;
    }
    const rt = rawType(t, desc, s.value);
    localTypes.set(name, rt);
    out.push(bindLocal({ ...s, name, typeNameEnc: rt }, rt));
    // The name the source bound, its type projected from the reply: declared only where the
    // source wrote its type, as its bind was.
    out.push(typedAssign(s.name, t, asExpr(local(name), t, desc), declaredBind(s)));
  };

  const lowerDestructure = (s, out) => {
    out.push(s);
    if (!isRemoteCall(s.source)) return;
    for (const item of s.pattern || []) {
      const desc = slotTy(item) !== undefined && !item.discard && !isShapeEnc(slotTy(item)) ? asDescriptor(slotTy(item), typeDecls) : null;
      if (desc === null) continue;
      const name = raw(item.name);
      // What arrives in the slot: a name it rebinds declares nothing here, its slot's type all it has.
      localTypes.set(name, item.declares?.ty ?? slotTy(item));
      out.push(typedAssign(item.name, slotTy(item), asExpr(local(name), slotTy(item), desc), item.typeEnc !== undefined));
      if (item.named) { item.key = item.name; delete item.named; }
      item.name = name;
    }
  };

  // The cells of the actor being lowered, by name: what a set of one reads its value into.
  let actorCells = new Map();
  // A call that waits for another actor's reply: only a bind takes it (\`n <- Svc.f()\`).
  const awaitsReply = (v) => v?.type === 'DotCallExpr' || (v?.type === 'DotAccessExpr' && onActor(v)) || isMemberCall(v);

  // A read of another actor given straight to a List, Text, Math or Blob function
  // (\`List.size(Command.args)\`): bound first, as its type, so the function works on its value
  // as it would on a bound one. Out of an \`if\`'s condition, not its branches; not out of a loop,
  // a lambda or a short-circuit's right operand, where it might not run.
  const BUILTIN_ARGS = { ListMethodExpr: 'args', TextMethodExpr: 'args', GraphemeTextMethodExpr: 'args', BlobMethodExpr: 'args',
    MathMethodExpr: 'args', SizeExpr: 'arg', OverExpr: 'collection', ReduceExpr: 'collection', SortByExpr: 'list' };
  const CONDITIONAL = new Set(['Function', 'IfBranch', 'WhileStatement', 'RepeatStatement', 'FnRef']);
  // Each such read, innermost first: \`each(read)\` gives what stands in its place.
  const builtinReads = (node, each) => {
    if (!node || typeof node !== 'object' || CONDITIONAL.has(node.type)) return;
    if (node.type === 'IfExpr') { builtinReads(node.cond, each); return; }
    if (node.type === 'BinaryExpr' && (node.op === 'and' || node.op === 'or')) { builtinReads(node.left, each); return; }
    if (Array.isArray(node)) { node.forEach(n => builtinReads(n, each)); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') builtinReads(v, each);
    const key = BUILTIN_ARGS[node.type];
    if (!key) return;
    // An arg is the value itself, or a slot holding it (\`{ positional, expr }\`).
    const at = (holder, k) => {
      const slot = holder[k]?.expr !== undefined;
      const v = slot ? holder[k].expr : holder[k];
      if (!awaitsReply(v)) return;
      const r = each(v);
      if (r === v) return;
      if (slot) holder[k].expr = r; else holder[k] = r;
    };
    if (Array.isArray(node[key])) node[key].forEach((_a, i) => at(node[key], i));
    else at(node, key);
  };
  const hoistBuiltinArgs = (node, env, out) => builtinReads(node, (arg) => {
    const name = raw('a');
    const t = oneTy(arg);
    lowerStatement(t === undefined ? assign(name, arg) : typedAssign(name, t, arg), env, out);
    return local(name);
  });
  const readsIntoBuiltin = (e) => {
    let found = false;
    builtinReads(e, (arg) => { found = true; return arg; });
    return found;
  };

  // A call's or a read's receiver claimed a class of this program in place (\`(w as Box).ping()...\`),
  // one that has to be asked (holderOf): bound first, asked, as \`x = w as Box\` is, the call on the
  // bind. A dependency's class is claimed (\`(w as Svc::Counter).get()\`): the call goes to the
  // address given. Out of the statement, not out of a lambda, a branch or a short-circuit's right operand,
  // where it might not run.
  const hoistAskedReceivers = (node, env, out) => {
    if (!node || typeof node !== 'object' || CONDITIONAL.has(node.type)) return;
    if (node.type === 'IfExpr') { hoistAskedReceivers(node.cond, env, out); return; }
    if (node.type === 'BinaryExpr' && (node.op === 'and' || node.op === 'or')) { hoistAskedReceivers(node.left, env, out); return; }
    if (Array.isArray(node)) { node.forEach(n => hoistAskedReceivers(n, env, out)); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') hoistAskedReceivers(v, env, out);
    if (node.type !== 'DotCallExpr' && node.type !== 'DotAccessExpr') return;
    const t = node.object?.attestedAsEnc;
    if (t === undefined || !isInstance(t) || ast.dependencyTypes?.has(t) || holderOf(node.object, t, env) === null) return;
    const value = { ...node.object };
    delete value.attestedAsEnc;
    delete value.attestedAs;
    node.object = checked(value, t, asDescriptor(t, typeDecls), out, env);
    // Its address (src/wire.js), the value the bind holds.
    if (node.to?.kind === 'value' && node.to.name === value.name && node.object.type === 'Identifier') node.to = { ...node.to, name: node.object.name };
  };

  const lowerStatement = (s, env, out) => {
    hoistBuiltinArgs(s, env, out);
    hoistAskedReceivers(s, env, out);
    // A changed tuple, \`b = (...a, z: 3)\`: bound whole, its parts merged.
    if (undeclaredBind(s) && typeof s.name === 'string' && spreadsTuple(s.value)) {
      visit(s.value, env);
      // Its spreads all of plain values, it's a tuple written out, no merge.
      const t = mergedShape(s.value.type === 'ObjectMerge' ? s.value.parts : [s.value], env) ?? s.value.ty;
      out.push(inferredAssign(s, s.declares, t, s.value));
      env.set(s.name, t);
      return;
    }
    // \`:k, ...rest = a\`: the items named, then the rest, all of a but those.
    if (s.type === 'DestructureAssign' && s.pattern?.some(i => i.rest && typeof i.name === 'string')) {
      lowerRest(s, env, out);
      return;
    }
    // \`cell <- Svc.f()\`: the call bound first, as a typed bind of the cell's type is, then set.
    if (s.type === 'SetStatement' && !s.updateOp && awaitsReply(s.value)) {
      visit(s.value, env);
      const t = env.get(s.name) ?? actorCells.get(s.name);
      const name = raw(s.name);
      lowerStatement(t === undefined || isShapeEnc(t) ? assign(name, s.value) : typedAssign(name, t, s.value), env, out);
      out.push(copyBind(s, { value: local(name) }));
      return;
    }
    // \`el.f <- Svc.f()\`: the call bound first, then the field set from it, as a cell's is.
    if (s.type === 'ActorFieldSet' && !s.updateOp && awaitsReply(s.value)) {
      visit(s.value, env);
      const name = raw(s.fieldName);
      lowerStatement(assign(name, s.value), env, out);
      out.push(copyBind(s, { value: local(name) }));
      return;
    }
    // \`t Text = open(…)\`: a call replying an actor, bound as a type of another kind: the actor
    // bound first, then asked, as a name holding one is (\`f = open(…)\`, \`t Text = f\`).
    if (declaredBind(s) && asksActor(s.value, typedTy(s))) {
      visit(s.value, env);
      const name = raw(s.name);
      lowerStatement(assign(name, s.value), env, out);
      if (wholly(s.value)) actorish.add(name);
      lowerStatement(copyBind(s, { value: local(name) }), env, out);
      return;
    }
    // A name holding an actor bound to its own type, or to Anything, is that actor: bound as it
    // is, not asked (\`p One = o\`, o holding a One). Another type asks it (\`t Text = o\`).
    if (declaredBind(s) && s.value?.type === 'Identifier' && isActorSource(s.value)) {
      const held = localTypes.get(s.value.name) ?? s.value.ty ?? env.get(s.value.name);
      if (s.typeNameEnc === 'Anything' || (held !== undefined && JSON.stringify(s.typeNameEnc) === JSON.stringify(held))) {
        delete s.declared;
        out.push(s);
        bindScope(s, env);
        return;
      }
    }
    if (declaredBind(s) || s.type === 'RefDecl' || (s.type === 'Assign' && isDataType(bindTy(s)))) {
      visit(s.value, env);
      lowerTypedBind(s, env, out);
      bindScope(s, env);
      return;
    }
    if (s.type === 'DestructureAssign') {
      visit(s.source, env);
      lowerDestructure(s, out);
      for (const item of s.pattern || []) if (item.name) env.set(item.name, slotTy(item));
      return;
    }
    if ((s.type === 'Reply' || s.type === 'Return') && s.fields?.length > 1 && s.fields.some(f => f.spread)) s = mergeSpreads(s, env, out);
    // A lone spread of a List or a Map (\`return ...xs\`, \`...[1, 2]\`, \`...t.xs\`) is refused as one
    // beside other values is: a List's length is known only as it runs. A call's
    // (\`return ...mk()\`) forwards its reply.
    if ((s.type === 'Reply' || s.type === 'Return') && s.fields?.length === 1) {
      const f = s.fields[0];
      const isCall = (e) => e?.type === 'FunctionCallExpr' || e?.type === 'DotCallExpr';
      if (f.spread && typeof f.name === 'string') checkSpreadable(nameRead(f.name, f.binding), env);
      else if (f.spreadForward && !isCall(f.expr)) checkSpreadable(f.expr, env);
    }
    // A lone spread of a plain value (\`return ...n\`): the value, a positional one.
    if ((s.type === 'Reply' || s.type === 'Return') && s.fields?.length === 1 && s.fields[0].spread && typeof s.fields[0].name === 'string') {
      const f = s.fields[0];
      if (plainSpread(nameRead(f.name, f.binding), env)) {
        // The name replied, as \`return n\` writes it.
        const field = { name: f.name, positional: true, ...(f.loc && { loc: f.loc }) };
        point(field, f.binding);
        s = { ...s, fields: [field] };
      }
    }
    // A forward of a union of shapes (\`return ...c()\`, \`c\` replying a conditional's tuples): the
    // reply held whole, and that spread, each value tagged by its own shape as it runs.
    if ((s.type === 'Reply' || s.type === 'Return') && s.fields?.length === 1 && s.fields[0].spreadForward) {
      const e = s.fields[0].expr;
      const t = valueTy(e);
      if (allTuples(t) && !isShapeEnc(t)) {
        const name = raw('f');
        lowerStatement(typedAssign(name, t, e), env, out);
        s = { ...s, fields: [{ spread: true, name, localObject: true, type: null, ...(s.fields[0].loc && { loc: s.fields[0].loc }) }] };
      }
    }
    if (s.type === 'Reply' || s.type === 'Return') {
      for (const f of s.fields || []) {
        visit(f.expr ?? f.value, env);
        lowerField(f, env, out);
      }
      bindActorCalls(s.fields || [], env, out);
      out.push(s);
      return;
    }
    if (s.type === 'ImplicitReturn' && s.typeNameEnc !== undefined && s.expr) {
      visit(s.expr, env);
      const desc = descFor(s.typeNameEnc, s.expr);
      if (desc !== null) s.expr = checked(s.expr, s.typeNameEnc, desc, out, env);
      out.push(s);
      return;
    }
    hoistOwnCallArgs(s, env, out);
    visit(s, env);
    bindScope(s, env);
    out.push(s);
  };

  // A shape as its positional types and its named ones, and back (\`['Integer', {k: 'Text'}]\`,
  // or the map alone); null for a type that isn't one.
  const shapeParts = (t) => {
    if (!isShapeEnc(t)) return null;
    if (!Array.isArray(t)) return { pos: [], named: { ...t } };
    const last = t[t.length - 1];
    return last !== null && typeof last === 'object' && !Array.isArray(last) ? { pos: t.slice(0, -1), named: { ...last } } : { pos: [...t], named: {} };
  };
  const shapeOf = ({ pos, named }) => intern(Object.keys(named).length ? [...pos, named] : pos);
  // The shape a merge of these parts has, where each part's is known: positionals in order, of a
  // name given twice the last.
  const mergedShape = (parts, env) => {
    const out = { pos: [], named: {} };
    for (const p of parts) {
      let s;
      if (p.type === 'ObjectLiteral' || p.type === 'ObjectConstructor') {
        s = { pos: [], named: {} };
        for (const a of p.args) {
          const t = a.typeEnc ?? (typeof a.type === 'string' ? a.type : undefined) ?? valueTy(a.expr);
          if (t === undefined || t === null) return null;
          if (a.positional) s.pos.push(t); else s.named[a.key ?? a.name] = t;
        }
      } else s = shapeParts(p.type === 'Identifier' || p.type === 'RefRead' ? nameIn(p, env) : valueTy(p));
      if (!s) return null;
      out.pos.push(...s.pos);
      Object.assign(out.named, s.named);
    }
    return shapeOf(out);
  };

  // A spread's value's type, its members but null.
  const spreadMembers = (e, env) => {
    const t = e?.type === 'Identifier' || e?.type === 'RefRead' ? nameIn(e, env) : valueTy(e);
    return { t, ms: members(t).filter(m => m !== null && m !== 'null') };
  };
  // A plain value's spread is the value (\`...n\` is \`n\`; notes/several-values-take-the-spread-2026-12-28.md):
  // it's placed as a positional value.
  const plainSpread = (e, env) => { const { ms } = spreadMembers(e, env); return ms.length > 0 && ms.every(m => SCALARS.has(m)); };
  // A List's or a Map's spread would be a shape known only as it runs: \`(...xs, z: 3)\` is an error.
  const checkSpreadable = (e, env) => {
    const { ms } = spreadMembers(e, env);
    if (!ms.length) return;
    const shown = shownExpr(e);
    if (ms.every(m => isList(m))) throw new Error(`'...${shown}' spreads a List, whose length is known only as it runs: a tuple spreads`);
    if (ms.every(m => isMap(m))) throw new Error(`'...${shown}' spreads a Map, whose keys are known only as it runs: a tuple spreads`);
  };

  // A tuple written with a spread (\`(...a, z: 3)\`), and one merged from its parts.
  const spreadsTuple = (e) => (e?.type === 'ObjectConstructor' || e?.type === 'ObjectLiteral') && (e.args || []).some(a => a.spread);
  const toMerge = (node) => {
    const parts = [];
    let run = [];
    const flush = () => { if (run.length) parts.push({ type: 'ObjectLiteral', args: run }); run = []; };
    for (const a of node.args) {
      if (a.spread) { flush(); parts.push(a.expr); } else run.push(a);
    }
    flush();
    for (const k of Object.keys(node)) if (k !== 'loc') delete node[k];
    Object.assign(node, { type: 'ObjectMerge', parts });
  };

  // \`:k, ...rest = a\`: the other items bound from a as before, then \`rest\`: a without the
  // positionals they take and the names they name. A source that isn't a name is bound first,
  // so it's read once.
  const lowerRest = (s, env, out) => {
    const rest = s.pattern.find(i => i.rest);
    const others = s.pattern.filter(i => i !== rest);
    let source = s.source;
    // \`...t = v\` of one value: a tuple of one slot is its value (the collapse rule), bound as it is.
    if (s.holdsTuple) {
      const t = valueTy(source);
      if (t !== undefined && t !== 'Anything' && !allTuples(t)) { lowerStatement(typedAssign(rest.name, t, source), env, out); return; }
      // A union of shapes taken whole, null among them or not: the reply itself, nothing dropped.
      if (!others.length && allTuples(t) && !isShapeEnc(t)) { lowerStatement(typedAssign(rest.name, t, source), env, out); return; }
    }
    if (source?.type !== 'Identifier' && source?.type !== 'RefRead') {
      // Bound whole: as its shape where that's known, else as a tuple.
      const name = raw('r');
      const t = valueTy(source);
      // A union of shapes (a conditional's tuples) is held as it is, each read by its value's.
      lowerStatement(typedAssign(name, allTuples(t) ? t : wholeTy(source.ty), source), env, out);
      source = local(name);
    } else visit(source, env);
    // They take part of it, as \`x, ... = a\` does: a prefix (src/validate.js).
    if (others.length) lowerStatement({ ...s, pattern: others, source, prefix: true }, env, out);
    const skip = others.filter(i => i.positional || (i.discard && i.key === undefined)).length;
    const names = others.filter(i => i.named || i.key !== undefined).map(i => i.key ?? i.name);
    // Its shape, where the source's is known: the source's but those.
    const from = shapeParts(nameIn(source, env));
    // A union of shapes, taken whole (\`...t = c()\`), is that union.
    const whole = !skip && !names.length && allTuples(nameIn(source, env)) ? nameIn(source, env) : undefined;
    const t = from ? shapeOf({ pos: from.pos.slice(skip), named: Object.fromEntries(Object.entries(from.named).filter(([k]) => !names.includes(k))) }) : whole ?? wholeTy(rest.declares?.ty);
    out.push(inferredAssign({ name: rest.name, loc: s.loc }, rest.declares, t, typed({ type: 'TupleRest', source, skip, names }, t)));
    env.set(rest.name, t);
  };

  // A reply that spreads a Tuple beside other fields (\`return ...a, z: 3\`) replies them all:
  // its parts, each spread and each run of other fields, are merged into one Tuple, which it
  // spreads. A name two parts give is an error as it runs (notes/object-model-2026-12-02.md).
  const mergeSpreads = (s, env, out) => {
    const parts = [];
    let run = [];
    const flush = () => { if (run.length) parts.push({ type: 'ObjectLiteral', args: run }); run = []; };
    for (const f of s.fields) {
      if (f.spread) {
        const part = f.expr ?? nameRead(f.name, f.binding);
        if (plainSpread(part, env)) { run.push({ positional: true, expr: part, type: null }); continue; }
        checkSpreadable(part, env);
        flush(); parts.push(part); continue;
      }
      if (f.positional) run.push({ positional: true, expr: f.expr, type: null });
      else if (f.key !== undefined) run.push({ key: f.key, expr: f.value ?? f.expr, type: null });
      else if (f.sigil !== undefined) run.push({ key: f.sigil, expr: typed({ type: f.ref ? 'RefRead' : 'Identifier', name: f.sigil }, f.binding?.ty), type: null });
      else run.push({ key: f.name, expr: nameRead(f.name, f.binding), type: null });
    }
    // Every spread a plain value's: the reply written out, no merge.
    if (!parts.length) return { ...s, fields: s.fields.map(f => (f.spread ? { positional: true, expr: f.expr ?? nameRead(f.name, f.binding), type: null } : f)) };
    flush();
    const name = raw('m');
    parts.forEach(part => visit(part, env));
    const mt = mergedShape(parts, env);
    // Every part is typed, so the merge is.
    if (mt === undefined || mt === null) throw new Error('internal: a reply merged of spreads reached the as-checks with no shape');
    out.push(bindLocal({ type: 'Assign', declared: true, name, typeNameEnc: mt, value: typed({ type: 'ObjectMerge', parts }, mt) }, mt));
    env.set(name, mt);
    // Its shape known: its slots, each read typed, as a held tuple's spread replies them
    // (src/validate.js checkTypeValueSpreads). Else the merge, spread.
    const known = shapeParts(mt);
    if (known && [...known.pos, ...Object.values(known.named)].every(t => t !== undefined && t !== null)) {
      const read = (index, key, t) => typed({ type: 'IndexExpr', object: local(name), index, key }, t);
      return { ...s, fields: [
        ...known.pos.map((t, i) => ({ positional: true, expr: read(String(i), null, t), type: null })),
        ...Object.entries(known.named).map(([k, t]) => ({ key: k, value: read(null, k, t), type: null })),
      ] };
    }
    return { ...s, fields: [{ spread: true, name, type: null }] };
  };

  // A call of the actor's own function given to another actor (\`Log.note(#shout("up"))\`):
  // bound first, as its reply's type, so the send carries its value and that type. Bound just
  // ahead of its own statement: a block's (a loop's body, a branch's) are lowered as their own list.
  const hoistOwnCallArgs = (node, env, out) => {
    if (!node || typeof node !== 'object' || node.type === 'Function' || node.type === 'IfBranch') return;
    if (Array.isArray(node) && node.some(n => n && typeof n === 'object' && STATEMENTS.has(n.type))) return;
    if (Array.isArray(node)) { node.forEach(n => hoistOwnCallArgs(n, env, out)); return; }
    if (awaitsReply(node)) {
      for (const a of node.args || []) {
        const slot = a?.expr !== undefined ? 'expr' : null;
        const arg = slot ? a.expr : a;
        if (!ownCall(arg)) continue;
        const name = raw('a');
        const t = oneTy(arg);
        lowerStatement(t === undefined ? assign(name, arg) : typedAssign(name, t, arg), env, out);
        if (slot) a.expr = local(name); else node.args[node.args.indexOf(a)] = local(name);
      }
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') hoistOwnCallArgs(v, env, out);
  };

  const lowerList = (list, env) => {
    const out = [];
    // One given by \`&name\` (to a map, a reduce) is a function in a slot: it gives one value. One
    // given as a call's arg (\`run(&l, 3)\`, \`r.run(&l, 3)\`) goes to a function param, and stays a
    // function of its own.
    const given = new Set();
    const toParam = (x) => (x.type === 'FunctionCallExpr' || (x.type === 'DotCallExpr' && x.object?.name !== 'List')) && Array.isArray(x.args);
    const refs = (x) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(refs); return; }
      if (x.type === 'FnRef' && typeof x.name === 'string') given.add(x.name);
      const args = toParam(x) ? new Set(x.args.flatMap(a => (a?.type === 'NamedArgsBag' ? Object.values(a.fields || {}) : [a]))) : null;
      for (const [k, v] of Object.entries(x)) {
        if (k === 'loc' || !v || typeof v !== 'object') continue;
        if (k === 'args' && args) { for (const a of args) if ((a?.expr ?? a)?.type !== 'FnRef') refs(a); continue; }
        refs(v);
      }
    };
    refs(list);
    for (const s of list) if (s?.type === 'Assign' && s.value?.type === 'Function' && !given.has(s.name)) boundLambdas.add(s.value);
    for (const s of list) {
      if (s && typeof s === 'object' && !Array.isArray(s)) lowerStatement(s, env, out);
      else out.push(s);
    }
    list.splice(0, list.length, ...out);
  };

  // An `as` inside an expression has nowhere to hoist to, so it wraps in place.
  const wrapInPlace = (holder, key, t) => {
    if (isShapeEnc(t) || !holder[key]) return;
    const desc = descFor(t, holder[key]);
    if (desc !== null) holder[key] = asExpr(holder[key], t, desc);
  };
  // A value claimed a type in place (\`attestedAsEnc\`) is that type's \`as\`, as one written to a bind is.
  const attestedInPlace = (holder, key, env) => {
    const v = holder[key];
    if (!v || typeof v !== 'object' || v.attestedAsEnc === undefined) return;
    const t = v.attestedAsEnc;
    delete v.attestedAsEnc;
    delete v.attestedAs;
    wrapInPlace(holder, key, t, env);
  };

  // A public handler's typed params come from another actor, whose tags are only
  // claims, so each is checked on arrival.
  const checkParams = (fn) => {
    const leading = fn.body.findIndex(s => s.type !== 'BareTypeDecl');
    const at = leading === -1 ? fn.body.length : leading;
    const params = [...fn.params, ...fn.body.slice(0, at).map(s => ({ name: s.name, typeEnc: s.typeNameEnc }))];
    const assigned = new Set(fn.body.filter(s => s.type === 'Assign').map(s => s.name));
    const checks = [];
    for (const p of params) {
      if (!p?.name || p.rest || p.defaultValue || assigned.has(p.name) || p.typeEnc === undefined || isShapeEnc(p.typeEnc)) continue;
      const desc = asDescriptor(p.typeEnc, typeDecls);
      // The param is the checked value: the check reads the wire form into the type's own (a List, …).
      if (desc !== null) checks.push(typedAssign(p.name, p.typeEnc, asExpr(nameRead(p.name, p.declares, p.typeEnc), p.typeEnc, desc)));
    }
    // Before the body's first statement. The checks are binds, so none becomes the reply,
    // in a body of only its params too.
    fn.body.splice(at, 0, ...checks);
  };

  function visit(node, env) {
    if (!node || typeof node !== 'object') return;
    // An actor: its cells' types, for a set of one.
    if (Array.isArray(node.stateVarDecls) && Array.isArray(node.functions)) {
      const saved = actorCells;
      // Each cell's type, its binding's: one the file binds with none written is its value's.
      actorCells = new Map(node.stateVarDecls.filter(d => d?.name).map(d => [d.name, d.declares?.ty ?? d.typeNameEnc]));
      try {
        for (const [k, v] of Object.entries(node)) if (k !== 'type' && v && typeof v === 'object') visit(v, BLOCKS.has(k) ? new Map(env) : env);
      } finally { actorCells = saved; }
      return;
    }
    if (Array.isArray(node)) {
      if (node.some(n => n && typeof n === 'object' && STATEMENTS.has(n.type))) lowerList(node, env);
      else node.forEach(n => visit(n, env));
      return;
    }
    if (node.type === 'AsExpr') return;
    // A lambda given as a call's arg is a function of its own, as one bound to a name is: a reply of
    // one call spread (\`...f(b)\`) forwards that call's whole reply. (One a List function runs gives
    // each element's value.)
    if ((node.type === 'FunctionCallExpr' || node.type === 'DotCallExpr') && Array.isArray(node.args)) {
      for (const a of node.args) {
        const given = a?.type === 'NamedArgsBag' ? Object.values(a.fields || {}) : [a?.expr ?? a];
        for (const v of given) if (v?.type === 'Function') boundLambdas.add(v);
      }
    }
    // A lambda whose value is a call on an actor, or one forwarding an own call's reply, is one
    // that returns it (\`() -> b.pair()\` is \`() -> { return b.pair() }\`): its reply is bound below.
    if (node.type === 'Function' && boundLambdas.has(node) && !Array.isArray(node.body) && node.expr && Array.isArray(node.params)) {
      const inner = new Map(env);
      for (const p of node.params) if (p?.name) inner.set(p.key || p.name, p.typeEnc);
      const e = node.expr;
      if (!e.silent && !e.method?.endsWith('.') && (onActor(e) || isMemberCall(e) || onUntyped(e, inner) || ownForward(e))) {
        node.body = [{ type: 'Return', fields: [{ positional: true, expr: e }] }];
        node.expr = null;
      }
    }
    // A lambda whose value is a call replying an actor, its declared type another kind
    // (`(n Text) : Text -> open(n)`): one that returns it, so its reply's field asks the actor.
    if (node.type === 'Function' && !Array.isArray(node.body) && node.expr && Array.isArray(node.params)) {
      const inner = new Map(env);
      for (const p of node.params) if (p?.name) inner.set(p.key || p.name, slotTy(p));
      if (asksActor(node.expr, node.declaredReturnEnc)) {
        node.body = [{ type: 'Return', fields: [{ positional: true, expr: node.expr, typeEnc: node.declaredReturnEnc }] }];
        node.expr = null;
      }
    }
    // A lambda whose value reads another actor into a List function (\`(i Integer) -> List.size(C.args) + i\`)
    // is one that returns it, so the read is bound in its body.
    if (node.type === 'Function' && !Array.isArray(node.body) && node.expr && Array.isArray(node.params) && readsIntoBuiltin(node.expr)) {
      node.body = [{ type: 'Return', fields: [{ positional: true, expr: node.expr }] }];
      node.expr = null;
    }
    if (Array.isArray(node.params) && Array.isArray(node.body)) {
      const inner = new Map(env);
      for (const p of node.params) if (p?.name) inner.set(p.key || p.name, slotTy(p));
      if (node.type === 'Function') { lambdaDepth++; boundAt.push(boundLambdas.has(node)); }
      const lower = () => { returnTailCall(node, inner); lowerList(node.body, inner); };
      if (node.type === 'Function') lower();
      else {
        const saved = currentFn;
        currentFn = node;
        try { inFunction(node, lower); } finally { currentFn = saved; }
      }
      if (node.type === 'Function') {
        lambdaDepth--;
        boundAt.pop();
        // A lambda's value given by a call of the actor's function: the reply read into its type.
        const tail = node.body.at(-1);
        const t = tail?.type === 'ImplicitReturn' && ownCall(tail.expr) ? oneTy(tail.expr) : undefined;
        const desc = t !== undefined && typeDecls.has(t) ? asDescriptor(t, typeDecls) : null;
        if (desc !== null) tail.expr = asExpr(tail.expr, t, desc);
      }
      // A public handler's params come from another actor; any function's may be a call's
      // reply, in its wire form; a subscription's handler's are its replies: each is read into
      // its type on arrival.
      if ((typeof node.name === 'string' && !node.name.startsWith('@@') && node.type !== 'Function') || node.type === 'SubscribeCall') checkParams(node);
      if (node.expr) visit(node.expr, inner);
      // A param's default, as the function's own code (a spread's block in it: src/placed_spreads.js).
      for (const p of node.params) if (p?.defaultValue && typeof p.defaultValue === 'object') visit(p.defaultValue, inner);
      return;
    }
    // A plain value's spread is the value, a positional one.
    if (spreadsTuple(node)) node.args = node.args.map(a => (a.spread && plainSpread(a.expr, env) ? { positional: true, expr: a.expr, type: null } : a));
    if (spreadsTuple(node)) {
      for (const a of node.args) if (a.spread) checkSpreadable(a.expr, env);
      toMerge(node);
      node.parts.forEach(part => visit(part, env));
      return;
    }
    if (node.type === 'ObjectLiteral' || node.type === 'ObjectConstructor') {
      for (const a of node.args || []) {
        visit(a.expr, env);
        if (a.typeEnc !== undefined && a.expr) wrapInPlace(a, 'expr', a.typeEnc);
        // A call standing as a slot is its one value, as a built-in's arg is.
        else if (ownCall(a.expr) || fnValueCall(a.expr)) {
          const t = oneTy(a.expr);
          const desc = t !== undefined ? asDescriptor(t, typeDecls) : null;
          if (desc !== null) a.expr = asExpr(a.expr, t, desc);
        }
      }
      return;
    }
    if (node.type === 'DotCallExpr' || node.type === 'FunctionCallExpr') {
      visit(node.callee ?? node.object, env);
      for (const a of node.args || []) {
        if (a.expr) {
          visit(a.expr, env);
          if (a.typeNameEnc !== undefined) wrapInPlace(a, 'expr', a.typeNameEnc);
        } else visit(a, env);
      }
      return;
    }
    // `List.size(f())`: a built-in takes the reply as the value it is, read into its type. The
    // function an own one, a local or a value holding one (a param, a capture) alike.
    const oneValueOf = (a) => {
      const t = ownCall(a) || fnValueCall(a) || instanceRead(a) ? oneTy(a) : undefined;
      const desc = t !== undefined ? asDescriptor(t, typeDecls) : null;
      return desc !== null ? asExpr(a, t, desc) : a;
    };
    if (BUILT_IN_METHODS.has(node.type)) {
      node.args = (node.args || []).map(a => {
        visit(a, env);
        return oneValueOf(a);
      });
      return;
    }
    // Markup's \`#{…}\`: the value it shows, as a built-in's arg is.
    if (node.type === 'DomConstructor') {
      for (const [k, v] of Object.entries(node)) {
        if (k === 'type' || !v || typeof v !== 'object') continue;
        visit(v, env);
      }
      for (const c of node.children || []) if (c?.type === 'strinterp' && c.expr) c.expr = oneValueOf(c.expr);
      return;
    }
    // A size's value, the list a List function walks: as a built-in's arg is.
    const listSlot = { SizeExpr: 'arg', OverExpr: 'collection', ReduceExpr: 'collection', SortByExpr: 'list' }[node.type];
    if (listSlot && node[listSlot]) {
      for (const [k, v] of Object.entries(node)) {
        if (k === 'type' || !v || typeof v !== 'object') continue;
        visit(v, BLOCKS.has(k) ? new Map(env) : env);
      }
      node[listSlot] = oneValueOf(node[listSlot]);
      return;
    }
    // `f().status`: the call's reply comes back in its wire form, so it is read into
    // the type its function returns before the field is. The function an own one, a value
    // holding one (a local lambda, a param, a capture), or a file's this one uses
    // (`Model.ticket(slug).title`) alike.
    if (node.type === 'DotAccessExpr' && (ownCall(node.object) || fnValueCall(node.object) || depCall(node.object)) && typeDecls.has(oneTy(node.object))) {
      visit(node.object, env);
      const t = oneTy(node.object);
      node.object = asExpr(node.object, t, asDescriptor(t, typeDecls));
      return;
    }
    // An operand's own `as` where it can't be bound first (a loop's condition, run on each pass):
    // `(v as Integer) + 1 <= n`.
    if (node.type === 'BinaryExpr' || node.type === 'UnaryExpr') {
      for (const k of ['left', 'right', 'operand']) {
        if (!node[k]) continue;
        visit(node[k], env);
        if (node[k].attestedAsEnc === undefined) continue;
        const { attestedAsEnc: t, attestedAs: _, ...value } = node[k];
        node[k] = value;
        wrapInPlace(node, k, t);
      }
      return;
    }
    // An interpolation part's own \`as\`: \`"#{b as Text}"\`.
    if (node.type === 'InterpolatedString') {
      for (const p of node.parts || []) {
        if (p?.kind !== 'expr' || !p.expr) continue;
        visit(p.expr, env);
        const t = p.expr.attestedAsEnc;
        if (t === undefined) continue;
        // In place: a value's type (\`ty\`) isn't a key a copy takes.
        delete p.expr.attestedAsEnc;
        delete p.expr.attestedAs;
        wrapInPlace(p, 'expr', t);
      }
      return;
    }
    if (node.type === 'IfBranch' || (node.expr && node.typeNameEnc !== undefined && !STATEMENTS.has(node.type))) {
      visit(node.expr, env);
      if (node.body) visit(node.body, new Map(env));
      if (node.expr && node.typeNameEnc !== undefined) wrapInPlace(node, 'expr', node.typeNameEnc);
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'type' || !v || typeof v !== 'object') continue;
      visit(v, BLOCKS.has(k) ? new Map(env) : env);
    }
  }

  // What a constructor block runs is its initBody. A cell set from a call (to the
  // actor's own function, one of an actor it's declared in, or another actor) or with
  // a claimed type binds it as a handler's typed local is bound, then stores it: the
  // reply's one value, its \`as\` checked. A failed \`as\` fails the construction, the
  // file's own included.
  const lowerConstructorBlock = (actor) => {
    const env = new Map((actor.initParams || []).filter(p => p?.name).map(p => [p.name, p.typeEnc]));
    const ownFns = new Set((actor.functions || []).map(f => f.name));
    const isCall = (v) => v?.type === 'DotCallExpr' || (v?.type === 'FunctionCallExpr' && (ownFns.has(v.callee?.name) || v.outerFnCall));
    const out = [];
    for (const s of actor.initBody || []) {
      hoistBuiltinArgs(s, env, out);
      const decl = s.type === 'StateAssign' ? (actor.stateVarDecls || []).find(d => d.name === s.name) : null;
      // The cell's type, its binding's: one bound with none written is its value's.
      const t = decl?.declares?.ty ?? decl?.typeNameEnc;
      if (!decl || !(isCall(s.value) || s.value?.attestedAsEnc !== undefined)) {
        out.push(s);
        if (s.type === 'StateAssign') env.set(s.name, t);
        continue;
      }
      const name = raw(s.name);
      const bound = [];
      lowerStatement(t === undefined ? assign(name, s.value) : typedAssign(name, t, s.value), env, bound);
      out.push(...bound, copyBind(s, { value: local(name) }));
      env.set(s.name, t);
    }
    if (actor.initBody) actor.initBody.splice(0, actor.initBody.length, ...out);
  };

  // `c <- f()` anywhere, f a function of the actor or of one it's in: the cell holds
  // the reply's one value, unless it is a Tuple cell. So does `c <- if … { f() } else { … }`
  // (or a `catch`): a branch may give the reply, in its wire form, so the value is read into
  // the cell's type whichever branch gives it.
  const markCellCalls = (actor) => {
    const ownFns = new Set((actor.functions || []).map(f => f.name));
    const cellTypes = new Map((actor.stateVarDecls || []).map(d => [d.name, d.declares?.ty ?? d.typeNameEnc]));
    const isOwnCall = (v) => v?.type === 'FunctionCallExpr' && (ownFns.has(v.callee?.name) || v.outerFnCall);
    const holdsOwnCall = (v) => {
      if (!v || typeof v !== 'object') return false;
      if (Array.isArray(v)) return v.some(holdsOwnCall);
      if (isOwnCall(v)) return true;
      return Object.entries(v).some(([k, x]) => k !== 'loc' && x && typeof x === 'object' && holdsOwnCall(x));
    };
    const mark = (node, cells) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => mark(n, cells)); return; }
      if (node.type === 'RefDecl' && typeof node.name === 'string') cells.set(node.name, node.typeNameEnc);
      if (node.type === 'SetStatement' && isOwnCall(node.value) && !isShapeEnc(cells.get(node.name))) {
        // Its reply comes back in its wire form, read into the cell's type as a bind's is.
        const t = cells.get(node.name);
        const desc = known(t) ? asDescriptor(t, typeDecls) : null;
        if (desc !== null) node.value = asExpr(node.value, t, desc);
        else node.soleValue = true;
      } else if (node.type === 'SetStatement' && (node.value?.type === 'IfExpr' || node.value?.type === 'CatchExpr') && holdsOwnCall(node.value)) {
        const t = cells.get(node.name);
        const desc = known(t) && !isShapeEnc(t) ? asDescriptor(t, typeDecls) : null;
        if (desc !== null) node.value = asExpr(node.value, t, desc);
      }
      for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') mark(v, cells);
    };
    // A function's body, and the actor's own (a `sub`'s handler is in it), and its constructor's.
    for (const f of actor.functions || []) mark(f.body, new Map(cellTypes));
    mark(actor.initBody, new Map(cellTypes));
    mark(actor.constructorBody, new Map(cellTypes));
  };

  collectActors(ast.actors);
  visit(ast.actors, new Map());
  for (const actor of ast.actors || []) lowerConstructorBlock(actor);
  for (const actor of ast.actors || []) markCellCalls(actor);
  // What claims a type in place is left: a bind's value claiming the bind's type has it, and any
  // other (\`(List.at(cs, 0) as Column).slug\`, \`List.at(ts, k as Integer)\`) is read as that type in
  // place, so no value carries a claim past here.
  const seen = new Set();
  const settle = (node) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    const keys = Array.isArray(node) ? node.keys() : Object.keys(node).filter(k => k !== 'loc');
    for (const k of keys) {
      const v = node[k];
      if (!v || typeof v !== 'object') continue;
      settle(v);
      if (v.attestedAsEnc === undefined) continue;
      // An \`as\` holds its value's claim; a bind, its value's claiming its own type.
      if ((node.type === 'AsExpr' && k === 'expr') || (k === 'value' && node.typeNameEnc !== undefined && sameTy(node.typeNameEnc, v.attestedAsEnc))) { delete v.attestedAsEnc; delete v.attestedAs; }
      else attestedInPlace(node, k, new Map());
    }
  };
  settle(ast.actors);
  answerOwnClasses(ast);
}

// An actor asked for its own class, or one it descends from (\`b @Box = a\`, \`a as @Box\`, \`a\` held as
// an Actor), answers it with itself: an \`as C = () -> self\` clause, written here for each class a
// bind asks for, on that class and each that descends from it.
function answerOwnClasses(ast) {
  const asked = new Set();
  const seen = new Set();
  const collect = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (n.type === 'AsExpr' && n.ask && isInstance(n.typeNameEnc) && ownPath(n.typeNameEnc)) asked.add(n.typeNameEnc);
    for (const k of Object.keys(n)) if (k !== 'loc') collect(n[k]);
  };
  collect(ast.actors);
  if (!asked.size) return;
  const byName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  for (const a of ast.actors || []) {
    if (!a.name) continue;
    const lineage = [];
    for (let c = a, guard = new Set(); c && !guard.has(c); guard.add(c), c = byName.get(c.supertypes?.[0]?.supertype)) lineage.push(classEncIn(ast, c.name));
    for (const t of lineage) {
      if (!asked.has(t) || (a.asClauses || []).some(c => !c.negated && c.targetTypeEnc === t)) continue;
      // Typed as the typer types a clause written so (src/typing.js): its value the actor itself.
      (a.asClauses ??= []).push(typed({ type: 'AsClause', negated: false, expr: typed({ type: 'SelfValue' }, 'Actor'), targetTypeEnc: t }, t));
    }
  }
}

const sameTy = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

const BLOCKS = new Set(['body', 'then', 'else', 'thenBranch', 'elseBranch']);
const STATEMENTS = new Set([
  'Assign', 'RefDecl', 'DestructureAssign', 'Reply', 'Return', 'ImplicitReturn',
  'ExprStatement', 'ListDestructure', 'StateAssign', 'LaunchStatement', 'BareTypeDecl', 'SetStatement',
]);
