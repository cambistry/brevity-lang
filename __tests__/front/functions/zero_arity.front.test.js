import { compileTree } from '../helpers.js';

describe('zero-arity calls — errors', () => {
  it('a bare name of a function with params', () => {
    expect(() => compileTree('dbl = (x Integer) -> x * 2\n@go = { v Integer = dbl; return v }\n'))
      .toThrow(/'dbl' takes arguments — call it 'dbl\(…\)', or use &dbl/);
  });

  it('`as Function` names `&`', () => {
    expect(() => compileTree('get = { return 10 }\n@go = { g = get as Function; return 1 }\n'))
      .toThrow(/'get as Function' — the function itself is '&get'/);
  });

  it('`as Function` on an arg names `&`', () => {
    expect(() => compileTree(`
      @go = {
        x Integer = 10
        f = { x }
        ...s = (fn: f as Function)
        return 1
      }
    `)).toThrow("'f as Function' — the function itself is '&f'");
  });

  // A bare name is a call, so its reply goes where a function is wanted: the type says so.
  it('a function-typed field takes a bare name\'s reply, an error naming `&`', () => {
    expect(() => compileTree(`
      term Holder(fn: () -> (Integer))
      @go = {
        x Integer = 10
        f = { x }
        h Holder = Holder(fn: f)
        return 1
      }
    `)).toThrow("Type construction 'Holder(...)' named arg 'fn': 'Integer' is not assignable to '() -> (Integer)'; the function itself is '&f'");
  });

  it('a Function-typed param takes a bare name\'s reply, an error naming `&`', () => {
    expect(() => compileTree(`
      f = () -> 10
      g = (h Function) -> 1
      @go = { return g(f) }
    `)).toThrow("'g' parameter '0' is a function — use &f to pass by reference (line 4)");
  });

  it('a silent member called with its dot', () => {
    expect(() => compileTree('C = () -> *{\n  @add. = (i Integer) -> { x Integer = i }\n}\n@go = { c = C(); c.add.(2)...; return 1 }\n'))
      .toThrow(/never writes the silent dot — write 'add\(…\)\.\.\.'/);
  });
});
