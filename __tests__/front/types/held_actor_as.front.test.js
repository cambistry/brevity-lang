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
    @union = (b Boolean) -> {
      o One | Text = if (b) One() else "x"
      t Text = o
      return t
    }
    mkOne = () -> One()
    Maker = () -> *{ @make = { return One() } }
    ri = (b Boolean) : Text -> if (b) mkOne() else "x"
    rm = () : Text -> {
      k = Maker()
      return k.make()
    }
    @Box = (n Integer) -> *{
      @get = () -> { return n }
    }
    @bound = {
      a Actor = @Box(2)
      b = a as @Box
      return b.get()
    }
    @unboxed = {
      a = @Box(4)
      t Actor = a
      return 1
    }
    uc *One | Text = One()
    @fileCell = {
      w Text = uc
      return w
    }
    @narrowedLocal = {
      a *Actor = @Box(4)
      p *@Box = @Box(5)
      b @Box = a
      return b.get()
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

  it('a union with an actor among its members: asked if it is an actor, else checked', () => {
    expect(printContract(valueOf('@union', 't'))).toBe('as Text "Text" asks either');
  });

  // Each bound first, then asked: an \`if\` that may give one, as a value that may be an actor is;
  // an instance's call that replies one, as an actor is.
  it("a declared reply over an if's branches, or an instance's call: the actor asked", () => {
    const asked = (fn) => functionIn(tree, fn).body.filter(s => s.type === 'Assign' && s.value?.type === 'AsExpr' && s.value.ask).map(s => printContract(s.value));
    expect([...asked('ri'), ...asked('rm')]).toEqual(['as Text "Text" asks either', 'as Text "Text" asks actor']);
  });

  it('bound to Actor: bound as it is', () => {
    expect(valueOf('@unboxed', 't').type).toBe('Identifier');
  });

  // An \`as C = () -> self\` clause, for each class a bind asks for, on that class.
  it('asked for its own class: the class answers with itself', () => {
    expect(printContract(valueOf('@bound', 'b'))).toBe('as Box null asks actor');
    expect(tree.actors.find(a => a.name === 'Box__pub').asClauses.map(c => `${printContract(c)} ${c.expr.type}`)).toEqual(['as Box tagged "Box__pub" SelfValue']);
  });

  it('a union cell with an actor among its members: asked if it is an actor, else checked', () => {
    expect(printContract(valueOf('@fileCell', 'w'))).toBe('as Text "Text" asks either');
  });

  // Typed wider than its class, a cell may come to hold another actor; typed as its class, it points to one.
  it('a cell typed wider than the class it is given holds an instance', () => {
    const cell = (name) => functionIn(tree, '@narrowedLocal').body.find(s => s.type === 'RefDecl' && s.name === name);
    expect([printContract(cell('a')), printContract(cell('p'))]).toEqual(['a holds an instance', 'p']);
  });

  it("a cell set from an own call: an Anything cell takes the reply's one value, a typed one checks it", () => {
    expect([printContract(setOf('c')), printContract(setOf('d')), printContract(setOf('d').value)]).toEqual(['c sole value', 'd', 'as Integer "Integer"']);
  });
});

// A List's descriptor: a List of Anything checks each element is a value, no null; a bare List
// (`List[Anything?]`) checks none; a List of a type, each element by it.
describe("an as of a List: what it checks of each element", () => {
  const tree = compileTree(`
    @any = (xs List) -> {
      ys List[Anything] = xs as List[Anything]
      zs List = xs as List
      ns List[Integer] = xs as List[Integer]
      return List.size(ys) + List.size(zs) + List.size(ns)
    }
  `);
  const valueOf = (name) => functionIn(tree, '@any').body.find(s => s.type === 'Assign' && s.name === name).value;

  it('a value for Anything, none for a bare List, its type for a List of one', () => {
    expect(['ys', 'zs', 'ns'].map(n => printContract(valueOf(n)))).toEqual([
      'as List[Anything] {"l":"Anything"}',
      'as List[Anything | null] {"l":null}',
      'as List[Integer] {"l":"Integer"}',
    ]);
  });
});
