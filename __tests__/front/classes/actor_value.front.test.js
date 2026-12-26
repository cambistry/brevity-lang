import { compileTree } from '../helpers.js';

describe('a declared actor as a value — errors', () => {
  it('`k::x` on a param — `::` needs the actor written there', () => {
    expect(() => compileTree(`
      @N = actor {
        prot *Integer = 2
        new = () -> *{ @x = () -> 1 }
      }
      get = (k Actor) -> {
        x Integer = k::prot
        return x
      }
      @go = {
        x Integer = get(@N)
        return x
      }
    `)).toThrow("'k::prot' — '::' needs the actor written where it's used; 'k' is only known at runtime");
  });

  it('`k::x` bound statically is family-checked', () => {
    expect(() => compileTree(`
      @N = actor {
        prot *Integer = 2
        new = () -> *{ @x = () -> 1 }
      }
      @get = {
        k = @N
        x Integer = k::prot
        return x
      }
    `)).toThrow("'N::prot' — a protected member of 'N' is reached only from its family");
  });

  it('annotated as one it built', () => {
    expect(() => compileTree(`
      C = (n Integer) -> *{ @x = () -> n }
      @get = {
        k C = C
        return k
      }
    `)).toThrow("'k C = C': 'k C' takes an actor 'C' built, and 'C' itself isn't one — write 'k Actor = C'");
  });

  it('`Class` is an ordinary type name: `C` is not an actor `Class` built', () => {
    expect(() => compileTree(`
      C = (n Integer) -> *{ @x = () -> n }
      @get = {
        k Class = C
        return k
      }
    `)).toThrow("'k Class = C': 'k Class' takes an actor 'Class' built, and 'C' itself isn't one — write 'k Actor = C'");
  });

  it('`Class` is not a type', () => {
    expect(() => compileTree(`
      echo = (c Class) -> c
      @go = { return 1 }
    `)).toThrow("'Class' is not a type");
  });
});
