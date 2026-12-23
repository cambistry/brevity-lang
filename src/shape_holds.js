// A value of a shape (`o (Integer, k: Text) = …`, a param `(o (Integer, Integer))`) is a tuple
// (notes/tuple-is-a-form-2026-12-07.md), held as every target holds one: its type for codegen is
// `Tuple`, the shape kept beside it (`shapeEnc`). The front end has typed what it destructures from
// the shape already (src/call_types.js).
import { typedBind } from './ast.js';

// A shape's encoding: its positional types then a map of its named ones (`['Integer', {k: 'Text'}]`),
// or the map alone; a tagged form (`['%t', …]`, `['%or', …]`) is not one.
export const isShapeEnc = (t) => (Array.isArray(t) && !(typeof t[0] === 'string' && t[0].startsWith('%')))
  || (t !== null && typeof t === 'object' && !Array.isArray(t));

// A shape, or a union of shapes and null, as a tuple's type.
export const held = (t) => {
  if (isShapeEnc(t)) return 'Tuple';
  if (Array.isArray(t) && t[0] === '%or' && t.slice(1).some(isShapeEnc)) return ['%or', ...t.slice(1).map(m => (isShapeEnc(m) ? 'Tuple' : m))];
  return t;
};

// A value's type as a target holds it: its \`ty\` (src/typing.js), a shape a Tuple.
export const heldTy = (e) => (e && typeof e === 'object' && e.ty !== undefined ? held(e.ty) : undefined);

export function holdShapesAsTuples(ast) {
  const visit = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(visit); return; }
    // A bind, a local ref, or a file-level binding (an actor's \`stateVarDecls\`, which carry no type).
    if ((typedBind(n) || n.type === 'RefDecl' || (n.type === undefined && typeof n.name === 'string')) && n.typeNameEnc !== undefined) {
      const h = held(n.typeNameEnc);
      if (h !== n.typeNameEnc) { n.shapeEnc = n.typeNameEnc; n.typeNameEnc = h; }
    }
    if (Array.isArray(n.params)) {
      for (const p of n.params) {
        if (p?.typeEnc === undefined) continue;
        const h = held(p.typeEnc);
        if (h !== p.typeEnc) { p.shapeEnc = p.typeEnc; p.typeEnc = h; }
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
  };
  visit(ast.actors);
}

// A name's type as a target holds it: its binding's (src/names.js), the type its declaration
// gives it, whatever narrows it where it's read. A rest param's none: how one replies whole is
// `a-rest-param-replied-whole`'s.
const bindingTy = (b) => (b?.ty !== undefined && !b.decl?.rest ? held(b.ty) : undefined);
export const nameTy = (n) => bindingTy(n?.binding);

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
// a rest param its args' Tuple, a local function a Function. A declaration the compiler writes
// after names are bound (src/as_check.js) has no binding: its type written. A binding the typer
// left untyped: its declaration's written type, else a bind's value's.
export function rustNameTy(n) {
  const b = n?.binding ?? n?.declares;
  const d = b?.decl ?? n;
  // A rest param's args are a Tuple; a destructure's rest is what its binding says: a List's
  // (`[h, ...t]`) a List, a tuple's rest of one slot that slot's type.
  if (d?.rest && (b?.ty === undefined || b.ty === 'Tuple')) return 'Tuple';
  if (d?.type === 'Assign' && d.value?.type === 'Function') return 'Function';
  // The null type is `null`: `??` would take it for unknown.
  const t = b?.ty !== undefined ? b.ty : d?.typeNameEnc ?? d?.typeEnc ?? (n?.binding ? undefined : n?.typeNameEnc ?? n?.typeEnc) ?? heldTy(n?.value);
  return t !== undefined ? held(t) : undefined;
}
