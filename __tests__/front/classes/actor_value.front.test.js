import { compileTree, functionIn, printContract } from '../helpers.js';

describe('a declared actor as a value — errors', () => {
  it('outside the actor that declares it, it needs a fileName', () => {
    expect(() => compileTree(`
      @N = actor {
        new = () -> *{
          @named = { return @N }
        }
      }
    `)).toThrow('A declared actor as a value outside the actor that declares it requires a fileName');
  });

  it("a factory file's `class` needs a fileName", () => {
    expect(() => compileTree(`
      *() -->
      @class = { class }
    `)).toThrow('A declared actor as a value outside the actor that declares it requires a fileName');
  });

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

// A declared actor's value is its address, written whole once (src/actor_values.js
// addressActorValues): relative from the actor that declares it, else under the file's name.
describe('a declared actor as a value — its address', () => {
  const tree = compileTree(`
    C = () -> *{ @x = { return 1 } }
    @N = actor {
      new = () -> *{
        @named = { return @N }
      }
    }
    @here = { return C }
  `, { fileName: './c' });
  const values = (fn, actor) => {
    const out = [];
    const seen = new Set();
    const walk = (n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'ActorValue') out.push(printContract(n));
      for (const v of Object.values(n)) walk(v);
    };
    walk(functionIn(tree, fn, actor));
    return out;
  };

  it('from the actor that declares it, relative; from another, under the file', () => {
    expect(values('@here')).toEqual(['actor #<:~C>']);
    expect(values('@named', tree.actors.find(a => a.functions?.some(f => f.name === '@named')).name)).toEqual(['actor #<./c:N>']);
  });
});
