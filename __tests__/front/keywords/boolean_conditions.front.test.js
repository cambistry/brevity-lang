import { compileTree } from '../helpers.js';

describe('a Boolean? in a condition — compile errors', () => {
  const resolve = "'f' may be null or false: write 'f == true', 'f ?? false' or 'f != null'";

  it('an if of a value', () => {
    expect(() => compileTree(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        if (f) 1 else 2
      }
    `)).toThrow(resolve);
  });

  it('an if of statements', () => {
    expect(() => compileTree(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        if f { return 1 }
        return 2
      }
    `)).toThrow(resolve);
  });

  it('a repeat while', () => {
    expect(() => compileTree(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        k *Integer = 0
        repeat while f { k <- k + 1 }
        k
      }
    `)).toThrow(resolve);
  });

  it('an operand of and', () => {
    expect(() => compileTree(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        b = i >= 0 and f
        b
      }
    `)).toThrow(resolve);
  });

  it('an operand of or', () => {
    expect(() => compileTree(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        b = f or i > 0
        b
      }
    `)).toThrow(resolve);
  });

  it('the operand of not, with its own ways out', () => {
    expect(() => compileTree(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        b = not f
        b
      }
    `)).toThrow("'f' may be null or false: write 'f != true', 'f == false' or 'f == null'");
  });

  it('written in place, judged as one bound first', () => {
    expect(() => compileTree(`
      @g = (flags List[Boolean], i Integer) -> {
        if (i >= 0 and List.at(flags, i)) 1 else 2
      }
    `)).toThrow("'List.at(…)' may be null or false: write 'List.at(…) == true', 'List.at(…) ?? false' or 'List.at(…) != null'");
  });

  it('a nullable Boolean param', () => {
    expect(() => compileTree(`
      @g = (f Boolean?) -> { if (f) 1 else 2 }
    `)).toThrow(resolve);
  });
});
