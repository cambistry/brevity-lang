// A tuple is described by its slots' types (notes/tuple-is-no-type-2026-12-23.md): its \`ty\` is
// its entry list (\`['Integer', { k: 'Text' }]\`), a run of slots among them a rest's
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

// A value's type: its \`ty\` (src/typing.js).
export const heldTy = (e) => (e && typeof e === 'object' && e.ty !== undefined ? e.ty : undefined);

// A name's type: its binding's (src/names.js), the type its declaration gives it, whatever
// narrows it where it's read.
const bindingTy = (b) => b?.ty;
export const nameTy = (n) => bindingTy(n?.binding);

// A bind's type: its binding's (the one it declares, or the one it rebinds: src/names.js), else
// its value's.
export const bindTy = (s) => bindingTy(s?.declares ?? s?.binding) ?? heldTy(s?.value);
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

// A name's type as rust holds it (nameTy), read where it's read or where it's bound (`declares`):
// a local function a Function. A declaration the compiler writes after names are bound
// (src/as_check.js) has no binding: its type written. A binding the typer left untyped: its
// declaration's written type, else a bind's value's.
export function rustNameTy(n) {
  const b = n?.binding ?? n?.declares;
  const d = b?.decl ?? n;
  if (d?.type === 'Assign' && d.value?.type === 'Function') return 'Function';
  // The null type is `null`: `??` would take it for unknown.
  return b?.ty !== undefined ? b.ty : d?.typeNameEnc ?? d?.typeEnc ?? (n?.binding ? undefined : n?.typeNameEnc ?? n?.typeEnc) ?? heldTy(n?.value);
}

// Whether a bind holds its value as a tuple: its binding's type (src/names.js).
export const holdsTuple = (s) => isTupleTy(s?.declares?.ty);
