import { compileTree } from '../helpers.js';

describe('type declaration — parser', () => {
  it('a nullable positional field before a required one is required', () => {
    expect(() => compileTree(`
      term T(Text?, Integer)
      @go = () -> { t = T("a"); return 1 }
    `)).toThrow('expects 2 positional arguments, got 1');
  });
});

describe('type declaration — registry validation', () => {
  it('rejects two declarations of the same type name', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      term Point(Integer, Integer)
      @ping = () -> ok: 1
    `)).toThrow(/Duplicate type declaration: 'Point'/);
  });

  it('rejects duplicate field names within a type', () => {
    expect(() => compileTree(`
      term Point(x: Integer, x: Integer)
      @ping = () -> ok: 1
    `)).toThrow(/Duplicate field 'x' in 'Point'/);
  });
});

describe('type construction — Name(args)', () => {
  it('rejects too few arguments', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1)
        return result: 1
      }
    `)).toThrow(/Type construction 'Point\(\.\.\.\)' expects 2 positional arguments, got 1/);
  });

  it('rejects too many arguments', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2, 3)
        return result: 1
      }
    `)).toThrow(/Type construction 'Point\(\.\.\.\)' expects 2 positional arguments, got 3/);
  });

  // A construction takes its fields' types as a call takes its params'.
  it('rejects a positional arg of another type', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, "two")
        return result: 1
      }
    `)).toThrow("Type construction 'Point(...)' positional arg 2: 'Text' is not assignable to 'Integer'");
  });

  it('rejects a named arg of another type, a function field included', () => {
    expect(() => compileTree(`
      term Holder(fn: () -> (Integer))
      @go = {
        h = Holder(fn: 3)
        return result: 1
      }
    `)).toThrow("Type construction 'Holder(...)' named arg 'fn': 'Integer' is not assignable to '() -> (Integer)'");
  });
});

describe('type declares nothing', () => {
  it("'type T(…)' is an error", () => {
    expect(() => compileTree(`
      type Point(Integer, Integer)
      @go = () -> 1
    `)).toThrow();
  });
});
