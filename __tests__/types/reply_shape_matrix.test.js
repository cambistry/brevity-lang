import { compileSource } from '../helpers.js';
import { READS, shapes, source } from './reply_shapes.js';

// Every reply's value is typed (notes/every-name-is-typed-2026-12-08.md), and the check meets every
// reply in the language. This compiles each shape of the matrix (./reply_shapes.js) in the places
// it's green in, on the project's target (\`BREVITY_TARGET\`; \`compileSource\` alone compiles js).
// Built and run, every shape in every place: `npm run report:shapes`.
describe('a reply of each read, holder, form and place', () => {
  for (const { read, form, place, refused } of shapes(READS).filter(s => s.place.tested)) {
    it(`${read.name}, ${form.name}, in a ${place.name}${refused ? ': refused' : ''}`, () => {
      const compile = () => compileSource(source(read, form, place), { target: globalThis.BREVITY_TARGET });
      if (refused) expect(compile).toThrow(refused.error);
      else expect(compile).not.toThrow();
    });
  }
});
