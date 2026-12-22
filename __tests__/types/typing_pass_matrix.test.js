import { extract } from '../../index.js';
import { compileAst } from '../../src/compile_ast.js';
import { isUnion, members, isOptional, isTagged, isList, genericParams } from '../../src/type_enc.js';
import { READS, shapes, source, wanted } from './reply_shapes.js';

// The typing pass's reply (src/typing.js, notes/typed-tree-2026-12-09.md) of each shape of the
// reply-shape matrix (./reply_shapes.js), in every place: its function's `replyTy`, one entry
// collapsed, admits the `ty` the read is written to reply. A static type admits a value's tag
// (notes/plover-list-tags-2026-12-10.md): the same, `Anything`, `Actor` an instance's (one of the
// file's `instances`), a union one of whose members does, `Tuple` any tuple, a List type each element's tag by position, a tuple or names entry by entry.
const admits = (s, w, instances) => {
  if (JSON.stringify(s) === JSON.stringify(w) || s === 'Anything' || (s === 'Actor' && instances.has(w))) return true;
  if (isUnion(s)) return members(s).some(m => admits(m, w, instances));
  if (isOptional(s)) return admits(s[1], w, instances);
  if (isList(s) && isList(w)) {
    const els = w.length < 3 ? [] : isTagged(w[2]) || !Array.isArray(w[2]) ? [w[2]] : w[2];
    return els.every(e => genericParams(s).some(t => admits(t, e, instances)));
  }
  if (s === 'Tuple') return typeof w === 'object' && w !== null && !isTagged(w);
  if (Array.isArray(s) && Array.isArray(w)) {
    return s.length === w.length && isTagged(s) === isTagged(w) && (!isTagged(s) || s[0] === w[0]) && s.every((x, i) => admits(x, w[i], instances));
  }
  if (s && w && typeof s === 'object' && typeof w === 'object' && !Array.isArray(s) && !Array.isArray(w)) {
    return Object.keys(s).length === Object.keys(w).length && Object.keys(s).every(k => k in w && admits(s[k], w[k], instances));
  }
  return false;
};

describe('the typing pass\'s reply of each read, form and place', () => {
  for (const shape of shapes(READS).filter(s => !s.refused)) {
    const { read, form, place } = shape;
    it(`${read.name}, ${form.name}, in a ${place.name}`, () => {
      const ast = compileAst(extract(source(read, form, place)).ast, { target: 'js' }, (a) => a);
      const fn = ast.actors.flatMap(a => a.functions).find(f => [f.name, f.sourceName].some(n => n === 'f_shape' || n === '@f_shape'));
      const replyTy = fn.replyTy.length === 1 ? fn.replyTy[0] : fn.replyTy;
      expect({ replyTy, admits: admits(replyTy, wanted(shape).ty, ast.instanceTypes ?? new Set()) }).toEqual({ replyTy, admits: true });
    });
  }
});
