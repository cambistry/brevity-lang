import { compileTree, functionIn, printContract } from '../helpers.js';

// `n T = c`, `c` a name that may hold an actor: its value lowered once (src/as_check.js), an `as`
// that asks the actor for `T` and checks its reply, or checks the value
// (notes/codegen-decides-nothing-2026-12-22.md, rule 3).
describe('a typed bind of a name that may hold an actor', () => {
  const tree = compileTree(`
    use Counter = "/services/counter" as {
      get () -> (count: Integer)
    } | Integer
    use Service = "./service" as () -> *{
      ping. () => .
    } | Integer | Text
    One = () -> *{
      as Integer = () -> 1
      as Text = () -> "one"
    }
    pass = (x Anything) -> x
    n = () -> 1
    c *Anything = 0
    d *Integer = 0
    @child = {
      o = *One()
      w Integer = o
      return w
    }
    @here = {
      o = One()
      t Text = o
      p One = o
      q Anything = o
      return t
    }
    @remote = {
      s = Service()
      k Integer = s
      return k
    }
    @dep = {
      k Integer = Counter
      return k
    }
    @held = {
      a = pass(One())
      w Integer = a
      return w
    }
    @value = (v Anything, i Integer) -> {
      w Integer = v
      j Integer = i
      return w + j
    }
    @set! = {
      c <- n()
      d <- n()
    }
  `);
  const valueOf = (fn, name) => functionIn(tree, fn).body.find(s => s.type === 'Assign' && s.name === name).value;
  const setOf = (name) => functionIn(tree, '@set!').body.find(s => s.type === 'SetStatement' && s.name === name);

  it('a child, an instance made here, a remote instance and a dependency: the actor asked', () => {
    expect(['@child', '@here', '@remote', '@dep'].map((f, i) => printContract(valueOf(f, ['w', 't', 'k', 'k'][i])))).toEqual([
      'as Integer "Integer" asks actor',
      'as Text "Text" asks actor',
      'as Integer "Integer" asks actor',
      'as Integer "Integer" asks actor',
    ]);
  });

  it('an instance given back by a function: the actor asked', () => {
    expect(printContract(valueOf('@held', 'w'))).toBe('as Integer "Integer" asks actor');
  });

  it('a name held as Anything: asked if it is an actor, else checked', () => {
    expect(printContract(valueOf('@value', 'w'))).toBe('as Integer "Integer" asks either');
  });

  it('bound to its own type, to Anything, or a value of the type: bound as it is', () => {
    expect([valueOf('@here', 'p').type, valueOf('@here', 'q').type, valueOf('@value', 'j').type]).toEqual(['Identifier', 'Identifier', 'Identifier']);
  });

  it("a cell set from an own call: an Anything cell takes the reply's one value, a typed one checks it", () => {
    expect([printContract(setOf('c')), printContract(setOf('d')), printContract(setOf('d').value)]).toEqual(['c sole value', 'd', 'as Integer "Integer"']);
  });
});
