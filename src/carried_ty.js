// Every node codegen reads a type of carries it as `ty`, the one type field
// (notes/codegen-decides-nothing-2026-12-22.md, decision 2). The typer types expressions as it goes
// (src/typing.js); this, the front end's last step (src/compile_ast.js), gives the rest theirs:
// each from its binding, as the typer found it, where it has one, else the type it was written or
// lowered with.
import { typed } from './typing.js';
import { replyTy } from './singleton_classes.js';
import { fnSignatureForm, fnValueForm } from './fn_forms.js';

// A node that carries one type and no `ty` of the typer's, and the field it carries it in: a
// construction a pass made, a cell's declaration, a reply's written type, a cell's notify, an
// `as` clause's target, a record's field, a cell named as a callee, a write to an outer cell.
const CARRIES = { TypeConstruction: 'typeNameEnc', RefDecl: 'typeNameEnc', BareTypeDecl: 'typeNameEnc', ImplicitReturn: 'typeNameEnc',
  CellNotify: 'cellTypeEnc', AsClause: 'targetTypeEnc', TypeField: 'paramTypeEnc', Identifier: 'cellTypeEnc', OuterSet: 'outerTypeEnc' };
const bound = (n) => (n.declares ?? n.binding)?.ty;

export function typeCarried(ast) {
  const seen = new Set();
  // The cells of the actor being walked, by name: a write a pass made (src/flatten_classes.js)
  // has no binding, and is its cell's type.
  let cells = new Map();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    // A cell's declaration of an actor's (`stateVarDecls`) has no `type`.
    const carried = CARRIES[n.type] ?? (!n.type && typeof n.name === 'string' && n.typeNameEnc !== undefined ? 'typeNameEnc' : undefined);
    if (carried) {
      const t = n.ty === undefined && n[carried] !== undefined ? (n.type === 'Identifier' ? undefined : bound(n)) ?? n[carried] : undefined;
      // An actor's cell's, a field of its own as a slot's is: its declaration is copied (an
      // inherited cell's).
      if (t !== undefined) { if (n.type) typed(n, t); else n.ty = t; }
    }
    // A slot (a param, a destructured item, a call's arg, a reply's value, a document's field; a written param keeps
    // its type's name in `type`). A field of its own, so a copy of the slot (`{ ...p }`) carries it.
    else if (n.ty === undefined && n.type !== 'FnAddress' && n.type !== 'AsExpr'
      && ('positional' in n || 'key' in n || 'sigil' in n || 'cell' in n || typeof n.name === 'string' || 'expr' in n)
      && (n.typeEnc !== undefined || n.decoded || n.paramTypeEnc !== undefined || (('positional' in n || 'key' in n) && n.typeNameEnc !== undefined))) {
      // The binding it declares (a reply's field names a binding it doesn't: its type is the slot's).
      const t = (n.declares ?? (n.decoded ? n.binding : undefined))?.ty ?? n.typeEnc ?? n.paramTypeEnc ?? n.typeNameEnc;
      if (t !== undefined) n.ty = t;
    }
    // A read a pass made once the typer had run (a type's \`as\` called on it, src/type_value_reads.js):
    // its binding's type, as every read's is.
    if (n.type === 'Identifier' && n.ty === undefined && n.binding?.ty !== undefined) typed(n, n.binding.ty);
    // A cell's write: its cell's type.
    if ((n.type === 'StateAssign' || n.type === 'SetStatement') && n.ty === undefined && typeof n.name === 'string') {
      const t = n.binding?.ty ?? cells.get(n.name)?.ty;
      if (t !== undefined) typed(n, t);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
    // A \`use!\` brings its dependency into being and is its value: its type.
    if (n.type === 'UseBang' && n.ty === undefined && n.dep?.ty !== undefined) typed(n, n.dep.ty);
  };
  // The declarations first, so each write finds its cell's type.
  walk(ast.types);
  for (const a of ast.actors || []) {
    // Its cells: those it declares, those its params make, and a layer's it forwards
    // (`forwardCells`, src/singleton_classes.js).
    const decls = [...(a.initParams || []), ...(a.params || []), ...(a.stateVarDecls || []), ...(a.forwardCells || [])];
    for (const d of decls) walk(d);
    cells = new Map(decls.map(d => [d.name, d]));
    walk(a);
  }
  cells = new Map();
  walk(ast);
}

// What codegen asks of each function, decided once here: its reply's tag where it runs for a
// context (\`replyTag\`, src/singleton_classes.js replyTy), its signature (\`sigTy\`) and its type as
// a value, its family's clauses' (\`valueTy\`, src/fn_forms.js).
export function tagFunctions(ast) {
  const set = (f, k, v) => Object.defineProperty(f, k, { value: v, configurable: true, enumerable: false });
  for (const a of ast.actors || []) for (const f of a.functions || []) {
    if (typeof f.name !== 'string') continue;
    set(f, 'replyTag', replyTy(f));
    set(f, 'sigTy', fnSignatureForm(f));
    set(f, 'valueTy', fnValueForm(a.functions, f.name));
  }
}
