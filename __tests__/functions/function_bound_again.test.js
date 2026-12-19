import { compileSource } from '../helpers.js';

// A name bound to a function or to a constructor is never bound again, in a body as at file level
// (where a second definition is a duplicate): whatever the new value, it doesn't compile. Adding a
// clause to an overload (`f << …`) isn't binding it again.
describe('a function bound again in a body — compile errors', () => {
  it('a lambda bound again to a lambda', () => {
    expect(() => compileSource(`
      @go = {
        g = () -> 5
        h = &g
        g = () -> 6
        return h() * 10 + g()
      }
    `)).toThrow("'g' is bound to a function, which is never bound again (line 5): bind a new name");
  });

  it('a lambda bound again to a value', () => {
    expect(() => compileSource(`
      @go = {
        g = () -> 5
        g = 6
        return g
      }
    `)).toThrow("'g' is bound to a function, which is never bound again (line 4): bind a new name");
  });

  it('a function by reference bound again, in a function\'s body', () => {
    expect(() => compileSource(`
      f = (x Integer) -> x
      run = (n Integer) -> {
        h = &f
        h = &f
        return h(n)
      }
      @go = { return run(1) }
    `)).toThrow("'h' is bound to a function, which is never bound again (line 5): bind a new name");
  });

  it('in a lambda\'s body', () => {
    expect(() => compileSource(`
      @go = {
        w = () -> {
          g = () -> 5
          g = () -> 6
          return g()
        }
        return w()
      }
    `)).toThrow("'g' is bound to a function, which is never bound again (line 5): bind a new name");
  });

  it('a class bound to a local, bound again', () => {
    expect(() => compileSource(`
      Box = *(n Integer) -> { @get = { return n } }
      @go = {
        k = Box
        k = Box
        return 1
      }
    `)).toThrow("'k' is bound to a constructor, which is never bound again (line 5): bind a new name");
  });

  it('a term bound to a local, bound again', () => {
    expect(() => compileSource(`
      term T(Integer)
      @go = {
        m = T
        m = 5
        return 1
      }
    `)).toThrow("'m' is bound to a constructor, which is never bound again (line 5): bind a new name");
  });

  it('a clause added to an overload, and a value bound again: fine', () => {
    expect(() => compileSource(`
      @go = (k Integer) -> {
        f (Integer) -> (Text) = ()
        f << (n Integer) -> "l"
        a = 1
        a = 2
        return f(k + a)
      }
    `)).not.toThrow();
  });
});
