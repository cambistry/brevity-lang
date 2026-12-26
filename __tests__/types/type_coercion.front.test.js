import { extract } from '../../index.js';

describe('type coercion — runtime', () => {
  // `as` binds tighter than `??` and looser than arithmetic and comparison: `a as T? ?? d`
  // coerces, then defaults; `(a as T)` is a value anywhere; `d ?? a as T` coerces `a`.
  describe('as — then ??', () => {
    it('groups as written: the operand before ?? is the one coerced', () => {
      const { ast } = extract(`
        @f = (a Anything, b Integer, d Integer) -> {
          x Integer = a + b as Integer? ?? d
          return x
        }
      `);
      const fn = ast.actors[0].functions.find(f => f.name === '@f');
      expect(fn.body[0].value).toMatchObject({ type: 'BinaryExpr', op: '??', left: { type: 'BinaryExpr', op: '+', attestedAsEnc: ['%or', 'Integer', null] } });
    });
  });
});
