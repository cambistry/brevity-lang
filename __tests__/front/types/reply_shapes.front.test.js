import { compileTree } from '../helpers.js';
import { READS, HARVESTED, PROGRAMS, shapes, source, wanted, wrongSlots } from './reply_shapes.js';

// Every reply's value is typed (notes/every-name-is-typed-2026-12-08.md), and its slots tagged
// once, in the front end (src/slot_tags.js). Each shape of ./reply_shapes.js, every read in every
// form in every place, compiled to the lowered tree: refused with its error, or each slot of each
// of its replies tagged to go with the wire tag the read is written to reply
// (notes/reply-shape-matrix-in-two-stages-2026-12-28.md, stage 1).
const shapeFn = (tree, name) => tree.actors.flatMap(a => a.functions || []).find(f => [f.name, f.sourceName].includes(name));

for (const [what, reads] of [['read', READS], ['harvested read', HARVESTED]]) {
  describe(`a reply of each ${what}, form and place`, () => {
    for (const shape of shapes(reads)) {
      const { read, form, place, refused } = shape;
      it(`${read.name}, ${form.name}, in a ${place.name}${refused ? ': refused' : ''}`, () => {
        if (refused) { expect(() => compileTree(source(read, form, place))).toThrow(refused.error); return; }
        const fn = shapeFn(compileTree(source(read, form, place)), place.fn ? 'f_shape' : '@f_shape');
        // A lambda local the form is read through replies the read; one holding the form, the form.
        const lambdaW = place.name === "braced lambda's body" ? wanted(shape) : read.ty;
        expect(wrongSlots(fn, wanted(shape), lambdaW)).toEqual([]);
      });
    }
  });
}

describe("a program's reply", () => {
  for (const program of PROGRAMS) {
    it(program.name, () => {
      const probe = program.source.match(/@(probe[!.]?) =/)[1];
      expect(wrongSlots(shapeFn(compileTree(program.source), `@${probe}`), program.ty)).toEqual([]);
    });
  }
});
