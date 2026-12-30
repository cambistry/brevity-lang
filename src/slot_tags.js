// Each reply slot's wire tag, decided once (notes/codegen-decides-nothing-2026-12-22.md, decision 1):
// the front end's last step (src/compile_ast.js) writes it on the slot as `slotTag`, and each
// codegen emits it. A slot's tag is one of:
//   - `{ kind: 'static', tag }`: its type's tag, written out;
//   - `{ kind: 'value', members }`: read off its value at run time, among `members` (a union's, or
//     every type's where it admits `Anything`: src/codegen/ty_tags.js tyMembers);
//   - `{ kind: 'fn', tag, members }`: a function value, which may be of a narrower type than its
//     slot's: the value's own tag, else `tag`, the declared one; for a runtime that keeps no tag on
//     a function value, `members` to read off it where the declared type admits Anything, else
//     null, the declared tag;
//   - `{ kind: 'self', tag }`: `self`'s, "my class" (src/actor_values.js selfSlotTag).
// A tail value (`ImplicitReturn`) a branch replies has its slot's, as a reply's field does.
// A function value's reply (a lambda's) has its slots, each tagged, as `replyFields`.
// An arg given to a param of `Anything` or a union of one of the program's own functions, where
// its value alone doesn't say what it is on every target, is held as what it is: an own call's
// `argHeld` (by its position, a bag's by its keys), an instance call's arg's `heldAs`. Each is one
// of `{ kind: 'fn', ty }` (an own function as a value, its type as a value), `{ kind: 'lambda', ty }`
// (a function value written there, by its type), `{ kind: 'Blob' }` or `{ kind: 'actor' }`; null
// elsewhere. No arg is a Tuple (notes/tuples-don-t-nest-2026-12-24.md). A List written out whose
// element is Anything or a union holds each element so (\`elementsHeld\`).
// A List function's call of its function on its values (`over`, `reduce`, `sort by`): each arg's
// tag, in the call's order (`eachTags`): an accumulator's, an element's, an index's.
// A Tuple bound to a name of `Anything` or a union is one value of it, its layout with it: its value
// lowered to a `TupleAsValue` node of the slot's type.
// A cell's tag, by its declared type, is on its declaration and on each notice of it
// (`CellNotify`), and a setter's (`set@c`) on its param; a constructor param's on the param. A
// file-level tuple held (`...t = two()`) is a cell read by its slots, tagged by its shape.
import { typeTag, typeText, envTypeOf, hasGeneric, classNameOf } from './codegen/enc_names.js';
import { typeTagContext } from './codegen/type_table.js';
import { isDynamicTy, tyMembers } from './codegen/ty_tags.js';
import { selfSlotTag } from './actor_values.js';
import { enclosingChain } from './outer_reads.js';
import { isOutside } from './call_to.js';
import { resolveSuperclassChain } from './subclass.js';
import { heldTy, nameTy, isTupleTy, bindTy, mayBeTuple } from './shape_holds.js';
import { replyFieldsOf } from './call_types.js';
import { isFn, isOverload, isInstance, isList, listElement, isUnion, isNamedEntries } from './type_enc.js';
import { takesIndex } from './list_methods.js';
import { withoutNull } from './type_infer.js';

// A slot's tag, by its type `t`. No slot holds a tuple (notes/tuples-don-t-nest-2026-12-24.md):
// several values are spread where they're placed (notes/several-values-take-the-spread-2026-12-28.md).
function tagOf(ctx, t) {
  const tag = (u) => typeTag(ctx, u);
  const plain = (u) => (isDynamicTy(u) ? { kind: 'value', members: tyMembers(u, tag, ctx.typeDecls) } : { kind: 'static', tag: tag(u) });
  if (t === 'Function') return { kind: 'static', tag: 'Function' };
  // A one-slot shape is its slot (\`(Integer | Text)\`).
  if (Array.isArray(t) && t.length === 1 && !isNamedEntries(t[0]) && !(typeof t[0] === 'string' && t[0].startsWith('%'))) return tagOf(ctx, t[0]);
  // A function slot may hold a function of a narrower type than its own (a reply narrower, args
  // wider): its value's own tag goes out.
  if (isFn(t)) return { kind: 'fn', tag: tag(t), members: isDynamicTy(t) ? tyMembers(t, tag, ctx.typeDecls) : null };
  // An overload's tuple of functions is a function's value, and the empty tuple is none: each is
  // tagged by its type.
  if (isTupleTy(t) && !isOverload(t)) {
    throw new Error('internal: a slot holds a tuple: it is refused before its tag');
  }
  return plain(t);
}

// A field's type: its own, else its name's, else its value's. The null type is `null`.
const known = (...ts) => ts.find(t => t !== undefined);
// Whether each branch of an \`if\`, an \`else if\`'s each, ends in a reply.
const everyBranchReplies = (ifx) => !!ifx.then && !!ifx.else && [ifx.then, ifx.else].every(br => (br.type === 'IfExpr'
  ? everyBranchReplies(br) : ['Return', 'Reply'].includes(br.body?.at(-1)?.type)));
// What a write is followed by (src/published_cells.js): a cell's replay and its notice, no value.
const ADDED_AFTER_WRITE = new Set(['FnReplay', 'CellNotify']);
function slotType(f, cells) {
  const cell = (name) => cells.get(name)?.ty;
  if (f.positional) return known(f.ty, f.name ? known(nameTy(f), cell(f.name)) : undefined, heldTy(f.expr ?? f.value), f.binding?.ty);
  if ('sigil' in f) return known(f.ty, f.binding?.ty, nameTy(f), cell(f.sigil));
  const v = f.value;
  return known(f.ty, (v?.type === 'Identifier' || v?.type === 'RefRead') ? nameTy(v) : undefined, heldTy(v));
}

// A message's arg (an arg object: \`{ expr | name, positional, ty }\`): its type's tag, read off its
// value where its type is a union or admits Anything, a Tuple's shape; a granted address
// (src/entry_grants.js) by its ref type, \`*Text\`.
function argSlotTag(ctx, a) {
  if (a.expr?.grantOf) return { kind: 'static', tag: `${a.expr.grantOf.sigil}${typeText(a.expr.grantOf.of, ctx.depAliases)}` };
  const t = known(a.ty, a.expr ? known(heldTy(a.expr), a.expr.type === 'ObjectConstructor' ? a.expr.ty : undefined) : nameTy(a));
  if (t === undefined) throw new Error(`internal: an arg${a.name ? ` '${a.name}'` : ''} has no type to tag`);
  return tagOf(ctx, t);
}

// A call's args (written as a function's: \`f(1, k: 2)\`) as a message's, arg objects each with its
// tag (\`argTags\`): \`{ positional, named }\`.
export function callArgObjects(call) {
  const { args, argTags } = call;
  if (!argTags) throw new Error('internal: a call reached codegen with no arg tags');
  const bagAt = args.findIndex(a => a.type === 'NamedArgsBag');
  return {
    positional: args.flatMap((a, i) => (a.type === 'NamedArgsBag' ? [] : [{ expr: a, slotTag: argTags[i] }])),
    named: bagAt < 0 ? [] : Object.entries(args[bagAt].fields).map(([name, expr]) => ({ name, expr, slotTag: argTags[bagAt][name] })),
  };
}

// An own call's args (expressions, a trailing NamedArgsBag): each one's tag, a bag's by its keys.
function callArgTags(ctx, args) {
  const one = (e) => {
    const t = heldTy(e);
    if (t === undefined) throw new Error('internal: a call\'s arg has no type to tag');
    return tagOf(ctx, t);
  };
  return args.map(a => (a?.type === 'NamedArgsBag' ? Object.fromEntries(Object.entries(a.fields).map(([k, v]) => [k, one(v)])) : one(a)));
}

// What an arg (\`node\`) given to \`param\` is held as, where the param is Anything or a union.
// \`fnNamed\`: a function the calling actor reaches by its bare name, its own or an enclosing one's.
function heldAsOf(fnNamed, param, node) {
  if (!param || !isDynamicTy(param.ty) || !node) return null;
  const fn = node.type === 'FnRef' ? fnNamed(node.name) : undefined;
  if (fn) {
    const { valueTy } = fn;
    if (valueTy === undefined) throw new Error(`internal: no type for the function '${node.name}'`);
    return { kind: 'fn', ty: valueTy };
  }
  const t = heldTy(node);
  // A function value written there, or a reference to one bound here (\`&f\`, \`f\` a lambda, or a
  // name holding a function value, a param's): held as its address, of its type.
  if (node.type === 'Function' || (node.type === 'FnRef' && (node.reaches === 'lambda' || (node.reaches === 'value' && isFn(t))))) {
    if (!isFn(t)) throw new Error('internal: a function value with no function type');
    return { kind: 'lambda', ty: t };
  }
  if (t === 'Blob') return { kind: 'Blob' };
  if (t === 'Actor' || isInstance(t)) return { kind: 'actor' };
  return null;
}
// A value given to a slot of \`ty\`, where it's a Tuple, as one value of that type: itself, or
// each branch's value of an \`if\` (its expression, or its body's last line).
function asValue(e, ty) {
  if (e?.type === 'IfExpr') {
    for (const br of [e.then, e.else]) {
      if (br?.type === 'IfExpr') { asValue(br, ty); continue; }
      const last = br?.body?.[br.body.length - 1];
      if (br?.expr) br.expr = asValue(br.expr, ty);
      else if (last?.type === 'ImplicitReturn') last.expr = asValue(last.expr, ty);
    }
    return e;
  }
  return e && (e.type === 'ObjectConstructor' || isTupleTy(heldTy(e))) ? { type: 'TupleAsValue', expr: e, ty, line: e.line } : e;
}

// A function's param for an arg: a positional's by its index, a named one's by its key.
const paramAt = (decl, at) => (typeof at === 'string'
  ? (decl?.params || []).find(p => p.positional === false && (p.key || p.name) === at)
  : (decl?.params || []).filter(p => p.positional)[at]);
// An actor's functions by name, as a call of one finds it (the last clause of a name): those it
// inherits (src/subclass.js resolveSuperclassChain), then its own over them.
const fnsBy = (fns) => fns.filter(f => f.name && !f.actorDef).map(f => [f.name, f]);
const ownFns = (actor, classes) => new Map([
  ...(actor?.name && classes ? fnsBy(resolveSuperclassChain(classes, actor).inheritedFunctions) : []),
  ...fnsBy(actor?.functions || []),
]);
// The function an actor reaches by a bare name: its own, else that of the innermost actor it's
// declared in that has one (src/outer_reads.js enclosingChain).
function fnReach(ast, actor) {
  const byName = new Map((ast.actors || []).map(a => [a.name ?? null, a]));
  const levels = [actor, ...(actor?.name ? enclosingChain(ast, actor).map(o => byName.get(o)) : [])].map(a => ownFns(a, byName));
  return (name) => levels.find(l => l.has(name))?.get(name);
}

function tagFields(ctx, fields, actor, cells) {
  if (!Array.isArray(fields) || fields[0]?.selfReturn) return;
  for (const f of fields) {
    if (!f || typeof f !== 'object' || f.spread || f.slotTag) continue;
    if (!f.positional && f.key === undefined && !('sigil' in f)) continue;
    if ((f.positional ? f.expr : f.value)?.type === 'SelfValue') { f.slotTag = { kind: 'self', tag: selfSlotTag(actor) }; continue; }
    const t = slotType(f, cells);
    // A lambda written as a reply declared a function type is that type, its row with it: a
    // declared input's name included, which the lambda's own form doesn't keep.
    const v = f.positional ? f.expr : f.value;
    if (v?.type === 'Function' && isFn(t)) Object.defineProperty(v, 'placedTy', { value: t, configurable: true, enumerable: false });
    // A function value's tag the front end worked out (src/validate.js lowerFnRefReplies).
    if (f.wireTag !== undefined) { f.slotTag = { kind: 'static', tag: f.wireTag }; continue; }
    // A forward's several values (\`return ...two()\`) are spread: their tags are the reply's
    // \`forwardFields\`' (src/call_types.js markForwardedReplies).
    if (f.spreadForward && isTupleTy(t) && !isOverload(t)) continue;
    // Every reply's value is typed (notes/every-name-is-typed-2026-12-08.md).
    if (t === undefined) throw new Error(`internal: a reply's ${f.positional ? 'value' : `'${f.key ?? f.sigil}'`} has no type to tag`);
    f.slotTag = tagOf(ctx, t);
  }
}

export function tagSlots(ast) {
  const ctx = typeTagContext(ast);
  const seen = new Set();
  // The type of the slot a List written out fills, where it's declared: a bind's, a param's, an
  // \`as\`'s. Its elements are held by it (\`elementsHeld\`), not by the literal's own type.
  const slotOf = new WeakMap();
  // Each actor's own slots are its own: one actor's walk doesn't go into another's.
  const actors = new Set(ast.actors || []);
  const walk = (n, actor, cells) => {
    if (!n || typeof n !== 'object' || seen.has(n) || (actors.has(n) && n !== actor)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(x => walk(x, actor, cells)); return; }
    if (n.type === 'Reply' || n.type === 'Return') tagFields(ctx, n.fields, actor, cells);
    // A List written out and read as a type (\`[…] as T\`, a declared reply's among them) is held by it.
    if (n.type === 'AsExpr' && n.expr?.type === 'ListLiteral' && n.typeNameEnc !== undefined) slotOf.set(n.expr, n.typeNameEnc);
    // A tail value, which a branch replies (\`if (c) { …; v }\`): its tag, where it has a type.
    if (n.type === 'ImplicitReturn' && !n.slotTag) {
      const t = known(n.ty, heldTy(n.expr));
      // An \`if\` each of whose branches replies (\`{ ...if (c) a() else b() }\`, src/validate.js
      // lowerReturnedIfs) gives no value: tagged as none, \`()\`. Any other value of several values
      // is no slot: its tuple is spread.
      if (n.expr?.type === 'IfExpr' && everyBranchReplies(n.expr)) n.slotTag = tagOf(ctx, []);
      else if (t !== undefined && !(mayBeTuple(t) && !isOverload(t))) n.slotTag = n.expr?.type === 'SelfValue' ? { kind: 'self', tag: selfSlotTag(actor) } : tagOf(ctx, t);
    }
    if (Array.isArray(n.forwardFields)) tagFields(ctx, n.forwardFields, actor, cells);
    // A Tuple bound to a name of \`Anything\` or a union is one value of it, its layout with it
    // (\`TupleAsValue\`): its value, or each branch's of an \`if\` giving it.
    if (n.type === 'Assign' && (bindTy(n) === 'Anything' || isUnion(bindTy(n)))) n.value = asValue(n.value, bindTy(n));
    if (n.type === 'Assign' && n.typeNameEnc !== undefined && n.value?.type === 'ListLiteral') slotOf.set(n.value, bindTy(n));
    // A member call's or read's reply, read as its type where it's one type (\`replyAs\`): its tag.
    if ((n.type === 'DotCallExpr' || n.type === 'DotAccessExpr') && n.replyAs === undefined) {
      const t = heldTy(n);
      if (t !== undefined && t !== null && !isTupleTy(t) && !isDynamicTy(t)) n.replyAs = typeTag(ctx, t);
    }
    // A message's args, each its tag; an own call's, on the call (\`argTags\`).
    if (n.type && Array.isArray(n.args)) {
      for (const a of n.args) if (a && typeof a === 'object' && a.type === undefined && ('expr' in a || typeof a.name === 'string') && !a.slotTag) a.slotTag = argSlotTag(ctx, a);
      if (n.type === 'FunctionCallExpr' && !n.argTags) n.argTags = callArgTags(ctx, n.args);
    }
    // A List function's call of its function: its args' tags, by their types.
    if ((n.type === 'OverExpr' || n.type === 'ReduceExpr' || n.type === 'SortByExpr') && !n.eachTags) {
      const list = withoutNull(heldTy(n.type === 'SortByExpr' ? n.list : n.collection));
      const el = isList(list) ? listElement(list) : undefined;
      const tys = n.type === 'SortByExpr' ? (n.byKey ? [el] : [el, el])
        : [...(n.type === 'ReduceExpr' ? [heldTy(n)] : []), el, ...(takesIndex(n) ? ['Integer'] : [])];
      if (tys.some(t => t === undefined)) throw new Error(`internal: a List function's call of its function has a value with no type`);
      n.eachTags = tys.map(t => tagOf(ctx, t, true));
    }
    // An own call's args, and an instance call's, each held as what it is where its param is
    // Anything or a union.
    // An own call's function is the calling actor's; one sent to an enclosing actor (\`to.owner\`,
    // src/call_to.js) is that actor's.
    if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && n.argHeld === undefined) {
      const fnNamed = fnReach(ast, actor);
      const classes = new Map((ast.actors || []).map(a => [a.name ?? null, a]));
      const decl = ownFns(isOutside(n) ? classes.get(n.to.owner) : actor, classes).get(n.callee.name);
      if (decl) {
        let i = 0;
        let j = 0;
        for (const a of n.args) {
          if (a?.type === 'NamedArgsBag') { for (const [k, v] of Object.entries(a.fields)) if (v?.type === 'ListLiteral' && paramAt(decl, k)) slotOf.set(v, envTypeOf(paramAt(decl, k))); continue; }
          const p = paramAt(decl, j++);
          if (a?.type === 'ListLiteral' && p) slotOf.set(a, envTypeOf(p));
        }
        n.argHeld = n.args.map(a => (a?.type === 'NamedArgsBag'
          ? Object.fromEntries(Object.entries(a.fields).map(([k, v]) => [k, heldAsOf(fnNamed, paramAt(decl, k), v)]))
          : heldAsOf(fnNamed, paramAt(decl, i++), a)));
      }
    }
    // An \`==\` or \`!=\` with an operand of Anything, a union or an optional compares by value
    // (\`byValue\`): two numbers as numbers, values of different kinds unequal.
    if (n.type === 'BinaryExpr' && (n.op === '===' || n.op === '!==') && n.byValue === undefined) {
      const dyn = (e) => { const t = heldTy(e); return t !== undefined && !isFn(t) && isDynamicTy(t); };
      if (dyn(n.left) || dyn(n.right)) n.byValue = true;
    }
    // A List written out whose element is Anything or a union: each element held as what it is,
    // as an arg to a param of that type.
    if (n.type === 'ListLiteral' && n.elementsHeld === undefined && n.elements.length > 0) {
      const list = withoutNull(slotOf.get(n) ?? heldTy(n));
      if (list === undefined) throw new Error('internal: a List written out has no type');
      const el = isList(list) ? listElement(list) : undefined;
      if (isDynamicTy(el)) n.elementsHeld = n.elements.map(e => heldAsOf(fnReach(ast, actor), { ty: el }, e));
    }
    if (n.type === 'DotCallExpr' && Array.isArray(n.args)) {
      const cls = classNameOf(heldTy(n.object));
      const classes = new Map((ast.actors || []).map(a => [a.name ?? null, a]));
      const decl = cls && classes.has(cls) ? ownFns(classes.get(cls), classes).get(`@${n.method}`) : undefined;
      if (decl) {
        const fnNamed = fnReach(ast, actor);
        let i = 0;
        for (const a of n.args) {
          if (!a || typeof a !== 'object' || a.heldAs !== undefined) continue;
          a.heldAs = heldAsOf(fnNamed, paramAt(decl, a.positional ? i++ : a.name), a.expr || { type: 'Identifier', name: a.name });
        }
      }
    }
    // A class's cells and constructor params, wherever a class is met (an overload's clause too).
    // A cell holding a tuple (\`...t = two()\` at file level) is read by its slots, no slot's: its tag,
    // as a cell's is inspected, is its shape's.
    for (const d of Array.isArray(n.stateVarDecls) ? n.stateVarDecls : []) {
      if (d.ty === undefined || d.slotTag) continue;
      d.slotTag = isTupleTy(d.ty) && !isOverload(d.ty) ? { kind: 'static', tag: typeTag(ctx, d.ty) } : tagOf(ctx, d.ty);
    }
    // A param is a slot where it's published or replied (a constructor's, an overload clause's
    // making a class): each function's and class's, by its type.
    for (const ps of [n.initParams, (n.type === 'Function' || n.type === 'FunctionDecl') && n.params]) {
      for (const p of Array.isArray(ps) ? ps : []) if (p && typeof p === 'object' && envTypeOf(p) !== undefined && !p.slotTag) p.slotTag = tagOf(ctx, envTypeOf(p));
    }
    if (n.type === 'CellNotify' && n.ty !== undefined) n.slotTag = tagOf(ctx, n.ty);
    // A dependency's coercion held as a cell (\`c Counter = use(…)\`): its type's tag.
    if (n.type === 'ServiceCoercion' && n.declares?.ty !== undefined && !n.slotTag) n.slotTag = tagOf(ctx, n.declares.ty);
    // A write to an enclosing actor's cell, or a base's: its cell's tag.
    if (n.type === 'OuterSet' && !n.slotTag) {
      if (n.ty === undefined) throw new Error(`internal: '${n.name} <-' has no cell type to tag`);
      n.slotTag = tagOf(ctx, n.ty);
    }
    // An \`as\` clause's reply (\`$as\`): its type as asked, its text; a union's read off the value. A
    // negated one replies the type asked, whatever it is.
    for (const c of Array.isArray(n.asClauses) ? n.asClauses : []) {
      if (c.negated || c.slotTag) continue;
      c.slotTag = isDynamicTy(c.ty) ? tagOf(ctx, c.ty) : { kind: 'static', tag: typeText(c.ty, ctx.depAliases) };
    }
    // A parent's layer built in another file (\`super(…)\`): each arg by its param's declared type,
    // as its text, the generic or shaped one's as its tag.
    if (n.type === 'RemoteNew') for (const a of n.args || []) if (!a.slotTag) a.slotTag = { kind: 'static', tag: hasGeneric(a.ty) ? typeTag(ctx, a.ty) : typeText(a.ty, ctx.depAliases) };
    // A dependency's field set (\`dep.f <- v\`): its value's tag, a name's by its binding.
    if (n.type === 'ActorFieldSet' && !n.slotTag) {
      const t = n.value?.type === 'Identifier' ? nameTy(n.value) : heldTy(n.value);
      if (t === undefined) throw new Error(`internal: '${n.objectName}.${n.fieldName}' is set to a value with no type to tag`);
      n.slotTag = tagOf(ctx, t);
    }
    // A body's last expression, its value where nothing else replies: its tag, as a tail value's.
    // A subscription's callback (\`sub x, (v) -> …\`) holds its body itself.
    const last = (n.type === 'Function' || n.type === 'FunctionDecl' || n.type === 'SubscribeCall') && Array.isArray(n.body) ? n.body[n.body.length - 1] : null;
    if (last?.type === 'ExprStatement' && !last.slotTag && !ADDED_AFTER_WRITE.has(last.expr?.type)) {
      const t = heldTy(last.expr);
      if (t !== undefined && !(mayBeTuple(t) && !isOverload(t))) last.slotTag = tagOf(ctx, t);
    }
    // A function of one expression (\`(x) -> x + 1\`): its value's tag (\`valueTag\`); a tuple's, none,
    // its slots being its reply's fields'.
    if (n.type === 'Function' && !Array.isArray(n.body) && n.expr && !n.valueTag) {
      const t = heldTy(n.expr);
      if (t !== undefined && t !== null && !(mayBeTuple(t) && !isOverload(t))) n.valueTag = tagOf(ctx, t);
    }
    // A construction sent (\`$new\`): the new actor it replies, held as one value, tagged.
    if (n.type === 'FunctionCallExpr' && n.op === '$new' && !n.heldTag) {
      const t = heldTy(n);
      if (t !== undefined && t !== null) n.heldTag = tagOf(ctx, t);
    }
    if (n.type === 'Function' || n.type === 'FunctionDecl') {
      const fields = replyFieldsOf(n);
      if (fields) {
        tagFields(ctx, fields, actor, cells);
        Object.defineProperty(n, 'replyFields', { value: fields, configurable: true, enumerable: false });
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && k !== 'binding' && k !== 'declares' && v && typeof v === 'object') walk(v, actor, cells);
  };
  for (const a of ast.actors || []) walk(a, a, new Map((a.stateVarDecls || []).map(d => [d.name, d])));
  // Each function value's row (src/fn_arms.js) has its value's type: an actor function's, a hidden
  // overload's included, as its declaration's value is typed, which is known only now.
  // A lambda bound to a name says by it whether it writes (src/typing.js fnType): \`g\`, \`g!\`.
  for (const r of ast.arms || []) {
    if (r.fn?.type === 'FunctionDecl' && r.fn.valueTy !== undefined) r.ty = r.fn.valueTy;
    else if (r.fn?.placedTy !== undefined) r.ty = r.fn.placedTy;
    else if (r.fn?.type === 'Function' && isFn(r.ty) && r.ty.slice(1).some(sig => sig.writes === undefined && 're' in sig)) {
      const name = String(r.op).split(':').pop();
      if (/^[a-z_][\w]*[!.]?$/i.test(name)) r.ty = ['%f', ...r.ty.slice(1).map(sig => (sig.writes === undefined ? { ...sig, writes: /[!.]$/.test(name) } : sig))];
    }
  }
  walk(ast.types, null, new Map());
}
