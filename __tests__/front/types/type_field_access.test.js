import { compileTree } from '../helpers.js';

describe('type field access — value.field', () => {
  it('a positional field has no name to read', () => {
    expect(() => compileTree(`
      term Point(Integer, y: Integer)
      @go = {
        p = Point(1, y: 2)
        return result: p.x as Integer
      }
    `)).toThrow(/Type 'Point' has no field 'x'/);
  });

  it('rejects access to an undeclared field on a TypeConstruction', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = () -> result: Point(1, 2).bogus as Integer
    `)).toThrow(/Type 'Point' has no field 'bogus'/);
  });

  it('rejects access to an undeclared field on a typed local', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2)
        return result: p.bogus as Integer
      }
    `)).toThrow(/Type 'Point' has no field 'bogus'/);
  });
});
