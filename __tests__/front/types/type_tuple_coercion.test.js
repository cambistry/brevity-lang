import { compileTree } from '../helpers.js';

describe('a tuple is no term — compile errors', () => {
  it('a tuple bound to a name of a term', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p Point = (1, 2)
        return result: 1
      }
    `)).toThrow("Cannot bind 'p Point' to a value that is (Integer, Integer)");
  });

  it('values bound to a name of a term', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p Point = 1, 2
        return result: 1
      }
    `)).toThrow("Cannot bind 'p Point' to a value that is (Integer, Integer)");
  });

  it('a tuple bound to a name of a union', () => {
    expect(() => compileTree(`
      @go = {
        x Integer | null = (1, 2)
        return result: 1
      }
    `)).toThrow("Cannot bind 'x Integer | null' to a value that is (Integer, Integer)");
  });
});
