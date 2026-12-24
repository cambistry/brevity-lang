// A function's type, the service document's signature form (notes/plover-tagged-forms-2026-11-24.md):
// \`["%f", { args, re, writes }]\`; as a value, each of its clauses' (\`fnValueForm\`). Decided once
// for each function, in the front end's last step (src/carried_ty.js tagFunctions).
import { returnShapes } from './return_shapes.js';
import { entryList } from './service_doc.js';
import { replyUnionOf } from './type_enc.js';

const enc = (t) => (t === undefined ? 'Anything' : t);

// `tyOf`, a param's type: its `ty`; a pass of the front end's that runs before the slots have it
// (src/validate.js typeEveryBind) gives its own reader.
export function fnSignatureForm(fn, tyOf = (p) => p.ty) {
  const sig = {};
  if (fn.params?.length) {
    sig.args = entryList(fn.params.map(p => ({ name: p.positional === false ? (p.key || p.name) : null, enc: enc(tyOf(p)), optional: !!p.defaultValue })));
  }
  const silent = fn.name.endsWith('.');
  if (!silent) {
    // Its reply, as the typer found it (src/typing.js); one that is itself on a path (a write's)
    // is left out, as its values alone are its reply.
    const found = returnShapes(fn);
    if (fn.replyTy !== undefined && !found.orSelf) sig.re = fn.replyTy;
    else {
      const shapes = found.alternatives.map(alt => entryList(alt.map(e => ({ name: e.name, enc: enc(e.typeEnc) }))));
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

