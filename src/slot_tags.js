// Each reply slot's wire tag, decided once (notes/codegen-decides-nothing-2026-12-22.md, decision 1):
// the front end's last step (src/compile_ast.js) writes it on the slot as `slotTag`, and each
// codegen emits it. A slot's tag is one of:
//   - `{ kind: 'static', tag }`: its type's tag, written out;
//   - `{ kind: 'value', members }`: read off its value at run time, among `members` (a union's, or
//     every type's where it admits `Anything`: src/codegen/ty_tags.js tyMembers);
//   - `{ kind: 'whole', else }`: a reply that is a Tuple held whole (`...t = two()`, `return t`), the
//     reply's one field: its shape, read off its value; `else`, its type's, where there is no value
//     to read. No other slot holds a Tuple (notes/tuples-don-t-nest-2026-12-24.md; src/validate.js
//     refuses one);
//   - `{ kind: 'fn', tag, members }`: a function value declared with a reply wider than its own
//     (`() -> (Anything)`): the value's own tag, else `tag`, the declared one; `members` for a
//     runtime that keeps no tag on a function value;
//   - `{ kind: 'self', tag }`: `self`'s, "my class" (src/actor_values.js selfSlotTag).
// A tail value (`ImplicitReturn`) a branch replies has its slot's, as a reply's field does.
// A function value's reply (a lambda's) has its slots, each static, as `replyFields`.
// A cell's tag, by its declared type, is on its declaration and on each notice of it
// (`CellNotify`), and a setter's (`set@c`) on its param; a constructor param's on the param. A
// file-level tuple held (`...t = two()`) is a cell, its tag its shape (`whole`).
import { typeTag, typeText, envTypeOf, hasGeneric } from './codegen/enc_names.js';
import { typeTagContext } from './codegen/type_table.js';
import { isDynamicTy, tyMembers } from './codegen/ty_tags.js';
import { selfSlotTag } from './actor_values.js';
import { heldTy, nameTy, isTupleTy } from './shape_holds.js';
import { replyFieldsOf } from './call_types.js';
import { isFn, isOverload } from './type_enc.js';

// A slot's tag, by its type `t`; `whole` when it is its reply's one field.
function tagOf(ctx, t, whole = false) {
  const tag = (u) => typeTag(ctx, u);
  const plain = (u) => (isDynamicTy(u) ? { kind: 'value', members: tyMembers(u, tag, ctx.typeDecls) } : { kind: 'static', tag: tag(u) });
  if (t === 'Function') return { kind: 'static', tag: 'Function' };
  if (isFn(t)) return isDynamicTy(t) ? { kind: 'fn', tag: tag(t), members: tyMembers(t, tag, ctx.typeDecls) } : { kind: 'static', tag: tag(t) };
  // An overload's tuple of functions is a function's value, and the empty tuple is none: each is
  // tagged by its type.
  if (isTupleTy(t) && !isOverload(t)) {
    if (!whole) throw new Error('internal: a slot holds a tuple: it is refused before its tag');
    return { kind: 'whole', else: plain(t) };
  }
  return plain(t);
}

// A field's type: its own, else its name's, else its value's. The null type is `null`.
const known = (...ts) => ts.find(t => t !== undefined);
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
  return tagOf(ctx, t, true);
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
    return tagOf(ctx, t, true);
  };
  return args.map(a => (a?.type === 'NamedArgsBag' ? Object.fromEntries(Object.entries(a.fields).map(([k, v]) => [k, one(v)])) : one(a)));
}

function tagFields(ctx, fields, actor, cells) {
  if (!Array.isArray(fields) || fields[0]?.selfReturn) return;
  for (const f of fields) {
    if (!f || typeof f !== 'object' || f.spread || f.slotTag) continue;
    if (!f.positional && f.key === undefined && !('sigil' in f)) continue;
    if ((f.positional ? f.expr : f.value)?.type === 'SelfValue') { f.slotTag = { kind: 'self', tag: selfSlotTag(actor) }; continue; }
    // A function value's tag the front end worked out (src/validate.js lowerFnRefReplies).
    if (f.wireTag !== undefined) { f.slotTag = { kind: 'static', tag: f.wireTag }; continue; }
    const t = slotType(f, cells);
    // Every reply's value is typed (notes/every-name-is-typed-2026-12-08.md).
    if (t === undefined) throw new Error(`internal: a reply's ${f.positional ? 'value' : `'${f.key ?? f.sigil}'`} has no type to tag`);
    f.slotTag = tagOf(ctx, t, fields.length === 1 && f.positional);
  }
}

export function tagSlots(ast) {
  const ctx = typeTagContext(ast);
  const seen = new Set();
  // Each actor's own slots are its own: one actor's walk doesn't go into another's.
  const actors = new Set(ast.actors || []);
  const walk = (n, actor, cells) => {
    if (!n || typeof n !== 'object' || seen.has(n) || (actors.has(n) && n !== actor)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(x => walk(x, actor, cells)); return; }
    if (n.type === 'Reply' || n.type === 'Return') tagFields(ctx, n.fields, actor, cells);
    // A tail value, which a branch replies (\`if (c) { …; v }\`): its tag, where it has a type.
    if (n.type === 'ImplicitReturn' && !n.slotTag) {
      const t = known(n.ty, heldTy(n.expr));
      if (t !== undefined) n.slotTag = n.expr?.type === 'SelfValue' ? { kind: 'self', tag: selfSlotTag(actor) } : tagOf(ctx, t, true);
    }
    if (Array.isArray(n.forwardFields)) tagFields(ctx, n.forwardFields, actor, cells);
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
    // A class's cells and constructor params, wherever a class is met (an overload's clause too).
    for (const d of Array.isArray(n.stateVarDecls) ? n.stateVarDecls : []) if (d.ty !== undefined && !d.slotTag) d.slotTag = tagOf(ctx, d.ty, true);
    // A param is a slot where it's published or replied (a constructor's, an overload clause's
    // making a class): each function's and class's, by its type.
    for (const ps of [n.initParams, (n.type === 'Function' || n.type === 'FunctionDecl') && n.params]) {
      for (const p of Array.isArray(ps) ? ps : []) if (p && typeof p === 'object' && envTypeOf(p) !== undefined && !p.slotTag) p.slotTag = tagOf(ctx, envTypeOf(p), true);
    }
    if (n.type === 'CellNotify' && n.ty !== undefined) n.slotTag = tagOf(ctx, n.ty, true);
    // A dependency's coercion held as a cell (\`c Counter = use(…)\`): its type's tag.
    if (n.type === 'ServiceCoercion' && n.declares?.ty !== undefined && !n.slotTag) n.slotTag = tagOf(ctx, n.declares.ty, true);
    // A write to an enclosing actor's cell, or a base's: its cell's tag.
    if (n.type === 'OuterSet' && !n.slotTag) {
      if (n.ty === undefined) throw new Error(`internal: '${n.name} <-' has no cell type to tag`);
      n.slotTag = tagOf(ctx, n.ty, true);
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
      n.slotTag = tagOf(ctx, t, true);
    }
    // A body's last expression, its value where nothing else replies: its tag, as a tail value's.
    // A subscription's callback (\`sub x, (v) -> …\`) holds its body itself.
    const last = (n.type === 'Function' || n.type === 'FunctionDecl' || n.type === 'SubscribeCall') && Array.isArray(n.body) ? n.body[n.body.length - 1] : null;
    if (last?.type === 'ExprStatement' && !last.slotTag && !ADDED_AFTER_WRITE.has(last.expr?.type)) {
      const t = heldTy(last.expr);
      if (t !== undefined) last.slotTag = tagOf(ctx, t, true);
    }
    // A function of one expression (\`(x) -> x + 1\`): its value's tag (\`valueTag\`).
    if (n.type === 'Function' && !Array.isArray(n.body) && n.expr && !n.valueTag) {
      const t = heldTy(n.expr);
      if (t !== undefined && t !== null) n.valueTag = tagOf(ctx, t, true);
    }
    // A construction sent (\`$new\`): the new actor it replies, held as one value, tagged.
    if (n.type === 'FunctionCallExpr' && n.op === '$new' && !n.heldTag) {
      const t = heldTy(n);
      if (t !== undefined && t !== null) n.heldTag = tagOf(ctx, t, true);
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
  walk(ast.types, null, new Map());
}
