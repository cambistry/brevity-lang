// A tuple is described by its slots' types (notes/tuple-is-no-type-2026-12-23.md): its \`ty\` is
// its entry list (\`['Integer', { k: 'Text' }]\`), a run of slots among them where nothing types them
// (\`[['%many', 'Anything']]\`, src/type_enc.js). Every target reads whether a value is one by
// \`isTupleTy\`, its one test.
import { isUnion, members } from './type_enc.js';

// A shape's encoding: its positional types then a map of its named ones (`['Integer', {k: 'Text'}]`),
// or the map alone; a tagged form (`['%t', …]`, `['%or', …]`) is not one.
export const isShapeEnc = (t) => (Array.isArray(t) && !(typeof t[0] === 'string' && t[0].startsWith('%')))
  || (t !== null && typeof t === 'object' && !Array.isArray(t));

// Whether a value of type \`t\` is a tuple: its type is its slots'.
export const isTupleTy = (t) => isShapeEnc(t);
// Whether one of a union's members is a tuple (\`(Integer, Text) | null\`).
export const mayBeTuple = (t) => isTupleTy(t) || (isUnion(t) && members(t).some(isTupleTy));
// Whether a value of type \`t\` is held as a tuple: one shape, or a union of them (a conditional's
// tuples), null among them or not (\`(Integer, k: Text) | null\`).
export const allTuples = (t) => isTupleTy(t) || (isUnion(t) && members(t).some(isTupleTy) && members(t).every(m => m === null || isTupleTy(m)));

// A value's type: its \`ty\` (src/typing.js).
export const heldTy = (e) => (e && typeof e === 'object' && e.ty !== undefined ? e.ty : undefined);

// A name's type: its binding's (src/names.js), the type its declaration gives it, whatever
// narrows it where it's read.
const bindingTy = (b) => b?.ty;
export const nameTy = (n) => bindingTy(n?.binding);
// A value's type as the typer found it (src/typing.js): a name's, its binding's; any other value's, its own.
export const valueTy = (e) => ((e?.type === 'Identifier' || e?.type === 'RefRead') && e.binding ? nameTy(e) : heldTy(e));

// A bind's type: its binding's (the one it declares, or the one it rebinds: src/names.js), else
// its value's.
export const bindTy = (s) => bindingTy(s?.declares ?? s?.binding) ?? heldTy(s?.value);
// A node's type, as codegen reads it: a bind's by its binding, any other's its `ty`.
export const tyOf = (n) => (n?.type === 'Assign' ? bindTy(n) : n?.ty);
// A value's one type, where it has one: none for a tuple's shape (its slots are its values') or
// `Anything`.
export const oneValueTy = (n) => (n?.ty !== undefined && !isShapeEnc(n.ty) && n.ty !== 'Anything' ? n.ty : undefined);
// A param's or a destructured item's type: the one written, else (`decoded`, one its binding
// types: a lambda's param, an item typed by its slot) its binding's.
export const slotTy = (p) => (p?.typeEnc !== undefined ? p.typeEnc : p?.decoded ? bindingTy(p.declares ?? p.binding) : undefined);
// A typed bind's type, where the front end reads it before the typer has run: the type written,
// else (`decoded`, one inference typed) its binding's.
export const typedTy = (s) => (s?.typeNameEnc !== undefined ? s.typeNameEnc : s?.decoded ? bindTy(s) : undefined);

// The binding of a name a function reads (src/names.js), where it reads it.
export function findBinding(fn, name) {
  const seen = new Set();
  const find = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return undefined;
    seen.add(n);
    if (Array.isArray(n)) { for (const x of n) { const b = find(x); if (b) return b; } return undefined; }
    if (n.name === name && n.binding) return n.binding;
    for (const [k, v] of Object.entries(n)) { if (k === 'loc' || !v || typeof v !== 'object') continue; const b = find(v); if (b) return b; }
    return undefined;
  };
  return find(fn);
}

// A name a function captures, its type as nameTy gives it.
export const captureTy = (fn, name) => bindingTy(findBinding(fn, name));

// A name's type, read where it's read or where it's bound (`declares`): its binding's. A
// declaration the compiler writes after names are bound (src/as_check.js) has no binding: its own.
// Of a name or a declaration only: an expression's value is held as its kind makes it.
const DECLARES = new Set(['Assign', 'SetStatement', 'StateAssign', 'RefDecl', 'BareTypeDecl', 'ImplicitReturn', 'AsExpr', 'TypeConstruction']);
export function rustNameTy(n) {
  const b = n?.binding ?? n?.declares;
  // The null type is `null`: `??` would take it for unknown.
  if (b?.ty !== undefined) return b.ty;
  const d = b?.decl ?? n;
  // A slot's `ty` is a field of its own (src/carried_ty.js).
  return typeof d?.type !== 'string' || DECLARES.has(d.type) || Object.prototype.propertyIsEnumerable.call(d, 'ty') ? tyOf(d) : undefined;
}

// Whether a bind holds its value as a tuple: its binding's type (src/names.js).
export const holdsTuple = (s) => allTuples(s?.declares?.ty);
// Whether a bind's value is a tuple, held whole: its type one shape or a union of them.
export const bindsTuple = (s) => allTuples(bindTy(s));
// A comparison with null (\`t == null\`) whose other side is a name holding a tuple, held whole as
// one that may be null holds a reply of null: that name; else null.
export const tupleAgainstNull = (e) => {
  if (e?.type !== 'BinaryExpr' || (e.op !== '===' && e.op !== '!==')) return null;
  const held = e.left?.type === 'NullLiteral' ? e.right : e.right?.type === 'NullLiteral' ? e.left : null;
  const decl = held?.type === 'Identifier' ? held.binding?.decl : null;
  return decl && bindsTuple(decl) ? held : null;
};
