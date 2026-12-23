import { compileTree } from '../helpers.js';

describe('named construction — rejected forms', () => {
  it('rejects a named key that is not a declared field', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = { p = Point(x: 1, z: 2)
        return result: 1 }
    `)).toThrow(/has no field named 'z'/);
  });

  it('rejects a named field filled positionally', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = { p = Point(1, 2)
        return result: 1 }
    `)).toThrow("Type construction 'Point(...)' expects 0 positional arguments, got 2");
  });

  it('rejects a positional field filled by name', () => {
    expect(() => compileTree(`
      term Point(Integer, y: Integer)
      @go = { p = Point(x: 1, y: 2)
        return result: 1 }
    `)).toThrow("Type construction 'Point(...)' expects 1 positional argument, got 0");
  });

  it('rejects a missing required field under named construction', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = { p = Point(x: 1)
        return result: 1 }
    `)).toThrow(/missing required field 'y'/);
  });

  it('rejects more than one missing required field, naming both', () => {
    expect(() => compileTree(`
      term Vec3(x: Integer, y: Integer, z: Integer)
      @go = { p = Vec3(x: 1)
        return result: 1 }
    `)).toThrow(/missing required fields 'y', 'z'/);
  });

  it('rejects too many positional args when a named arg is also present', () => {
    expect(() => compileTree(`
      term Point(Integer, y: Integer)
      @go = { p = Point(1, 2, 3, y: 9)
        return result: 1 }
    `)).toThrow("Type construction 'Point(...)' expects 1 positional argument, got 3");
  });

  it('rejects a required field left unfilled by a mix of pos + named', () => {
    expect(() => compileTree(`
      term Vec3(Integer, y: Integer, z: Integer)
      @go = { p = Vec3(1, z: 3)
        return result: 1 }
    `)).toThrow(/missing required field 'y'/);
  });
});
