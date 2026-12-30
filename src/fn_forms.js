// A function's type, the service document's signature form (notes/wire-tagged-forms-2026-11-24.md):
// \`["%f", { args, re, writes }]\`; as a value, each of its clauses' (\`fnValueForm\`). Decided once
// for each function, in the front end's last step (src/carried_ty.js tagFunctions).
import { returnShapes } from './return_shapes.js';
import { replyUnionOf } from './type_enc.js';
import { entryList } from './service_doc.js';

const enc = (t) => (t === undefined ? 'Anything' : t);
export const REST = ['%many', 'Anything'];

// `tyOf`, a param's type: its `ty`; a pass of the front end's that runs before the slots have it
// (src/validate.js typeEveryBind) gives its own reader.
export function fnSignatureForm(fn, tyOf = (p) => p.ty) {
  const sig = {};
  if (fn.params?.length) {
    // A rest (an else clause's, src/clause_lists.js) takes any args, of any number, or none: a run
    // (\`['%many', 'Anything']\`, notes/wire-tagged-forms-2026-11-24.md).
    sig.args = entryList(fn.params.map(p => ({ name: p.positional === false ? (p.key || p.name) : null, enc: p.rest ? REST : enc(tyOf(p)), optional: !!p.defaultValue })));
  }
  const silent = fn.name.endsWith('.');
  if (!silent) {
    // Its reply, as the typer found it (src/typing.js): its values, the actor itself (a writer's
    // self) left out.
    // A function the typer gives no reply (one made after it runs)
    // is read from its returns.
    if (fn.replyTy !== undefined) sig.re = fn.replyTy;
    else {
      const shapes = returnShapes(fn).alternatives.map(alt => entryList(alt.map(e => ({ name: e.name, enc: enc(e.typeEnc) }))));
      sig.re = shapes.length === 0 ? [] : shapes.length === 1 ? shapes[0] : replyUnionOf(shapes);
    }
  }
  sig.writes = silent || fn.name.endsWith('!');
  return ['%f', sig];
}

// A function of `fns` named `name` as a value's type: each of its clauses' profiles, in order
// (notes/overloads-are-tuples-2026-12-15.md, item 4).
export function fnValueForm(fns, name, tyOf) {
  const family = (fns || []).filter(f => f.name === name && !f.actorDef && !f.emptyOverload);
  return ['%f', ...family.map(f => fnSignatureForm(f, tyOf)[1])];
}

