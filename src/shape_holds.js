// A value of a shape (`o (Integer, k: Text) = …`, a param `(o (Integer, Integer))`) is a tuple
// (notes/tuple-is-a-form-2026-12-07.md), held as every target holds one: its type for codegen is
// `Tuple`, the shape kept beside it (`shapeEnc`). The front end has typed what it destructures from
// the shape already (src/call_types.js).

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
    if ((n.type === 'TypedAssign' || n.type === 'RefDecl' || (n.type === undefined && typeof n.name === 'string')) && n.typeNameEnc !== undefined) {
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
