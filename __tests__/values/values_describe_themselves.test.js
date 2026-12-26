import { expectBehavior } from '../helpers.js';

// A value is what it is wherever it goes: through a param of `Anything` it replies as it does held
// by its own type, its tag read off it. An actor's address, a Blob, a function value, a term of one
// field or more, a Tuple whose names a List cell's could be, each its own kind; `null` no List.
// See notes/typed-tree-target-values-2026-12-15.md.
describe('a value through `Anything` keeps its kind', () => {
  const script = `
    term Q(Integer)
    term P(x: Integer, y: Integer)
    id = (x Anything) -> x
    idN = (x: Anything) -> x
    g = (k Integer) -> k + 1
    @float = { return id(4e0) }
    @decimal = {
      d Decimal = 1.10
      return id(d)
    }
    @actor = (a Anything) -> id(a)
    @blob = {
      b Blob = "hel" as Blob
      return id(b)
    }
    @fn = { return id(&g) }
    @one = { return id(Q(3)) }
    @two = { return id(P(x: 1, y: 2)) }
    @pair = { return (head: 1, tail: 2) }
    @pairThrough = { return idN(x: (head: 1, tail: 2)) }
    @pairLam = {
      f = (x: Anything) -> x
      return f(x: (head: 1, tail: 2))
    }
    Box = () -> *{
      @inner = {
        f = (x: Anything) -> x
        return f(x: (head: 3, tail: 4))
      }
      @pass = (x: Anything) -> x
    }
    bx = Box()
    @pairInCls = { return bx.inner() }
    @pairCls = { return bx.pass(x: (head: 1, tail: 2)) }
    Box2 = () -> *{
      n *Anything = 0
      @put. = (x Anything) -> { n <- x }
      @putN. = (x: Anything) -> { n <- x }
      @keep! = (x Anything) -> { n <- x }
      @keepN! = (x: Anything) -> { n <- x }
      @get = { return n }
    }
    @kNamedFn = {
      b = Box2()
      b.keepN!(x: &g)
      return b.get()
    }
    @kNamedTuple = {
      b = Box2()
      b.keepN!(x: (a: 1, b: "x"))
      return b.get()
    }

    @dFn = {
      b = Box2()
      b.put(&g)...
      return b.get()
    }
    @dTuple = {
      b = Box2()
      b.putN(x: (a: 1, b: "x"))...
      return b.get()
    }
    @kFn = {
      b = Box2()
      b.keep!(&g)
      return b.get()
    }
    @kTuple = {
      b = Box2()
      b.keepN!(x: (a: 1, b: "x"))
      return b.get()
    }
    @blobEq = {
      a Blob = "x" as Blob
      b Blob = "x" as Blob
      c Blob = "y" as Blob
      return a == b, a == c
    }
    @union = (v Text | Blob) -> v
    @held = (a Actor) -> { return [a, a] }
    @sameActor = (a Actor, b Actor) -> { return a == b }
    @asList = (x Anything?) -> {
      xs = x as List[Integer]
      return List.size(xs)
    }
  `;

  it('a number: a Float whole, a Decimal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'float', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Float', to: 'c' } },
      { input: { id: '2', op: 'decimal', fr: 'c' } },
      { output: { id: '2', re: 1.1, ty: 'Decimal', to: 'c' } },
    );
  });

  it('an actor\'s address, a Blob, a function value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { actor: '#<abc>' }, ty: '*', fr: 'c' } },
      { output: { id: '1', re: '#<abc>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'blob', fr: 'c' } },
      { output: { id: '2', re: 'aGVs', ty: 'Blob', to: 'c' } },
      { input: { id: '3', op: 'fn', fr: 'c' } },
      { output: { id: '3', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
    );
  });

  it('an actor held by its address in a typed slot: in a List, equal by its address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { held: '#<abc>' }, ty: '*', fr: 'c' } },
      { output: { id: '1', re: ['#<abc>', '#<abc>'], ty: ['%t', 'List', ['*', '*']], to: 'c' } },
      { input: { id: '2', op: { sameActor: ['#<abc>', '#<abc>'] }, ty: ['*', '*'], fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: { sameActor: ['#<abc>', '#<x>'] }, ty: ['*', '*'], fr: 'c' } },
      { output: { id: '3', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('a Blob equal by its bytes, and a Blob into a union slot', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blobEq', fr: 'c' } },
      { output: { id: '1', re: [true, false], ty: ['Boolean', 'Boolean'], to: 'c' } },
      { input: { id: '2', op: { union: 'aGk=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '2', re: 'aGk=', ty: 'Blob', to: 'c' } },
      { input: { id: '3', op: { union: 'hi' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', re: 'hi', ty: 'Text', to: 'c' } },
    );
  });

  it('a term of one field and of two, and a Tuple named as a List cell is', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one', fr: 'c' } },
      { output: { id: '1', re: 3, ty: ':Q', to: 'c' } },
      { input: { id: '2', op: 'two', fr: 'c' } },
      { output: { id: '2', re: { x: 1, y: 2 }, ty: ':P', to: 'c' } },
      { input: { id: '3', op: 'pair', fr: 'c' } },
      { output: { id: '3', re: { head: 1, tail: 2 }, ty: { head: 'Integer', tail: 'Integer' }, to: 'c' } },
      { input: { id: '4', op: 'pairThrough', fr: 'c' } },
      { output: { id: '4', re: { head: 1, tail: 2 }, ty: { head: 'Integer', tail: 'Integer' }, to: 'c' } },
    );
  });

  it("a Tuple through a lambda's Anything param, and a lambda's in a class's function", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'pairLam', fr: 'c' } },
      { output: { id: '1', re: { head: 1, tail: 2 }, ty: { head: 'Integer', tail: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: 'pairInCls', fr: 'c' } },
      { output: { id: '2', re: { head: 3, tail: 4 }, ty: { head: 'Integer', tail: 'Integer' }, to: 'c' } },
    );
  });

  it("a function value and a Tuple given to an instance's Anything param: launched, called, bound; replied back", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'dFn', fr: 'c' } },
      { output: { id: '1', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'dTuple', fr: 'c' } },
      { output: { id: '2', re: { a: 1, b: 'x' }, ty: { a: 'Integer', b: 'Text' }, to: 'c' } },
      { input: { id: '3', op: 'kFn', fr: 'c' } },
      { output: { id: '3', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '4', op: 'kTuple', fr: 'c' } },
      { output: { id: '4', re: { a: 1, b: 'x' }, ty: { a: 'Integer', b: 'Text' }, to: 'c' } },
      { input: { id: '5', op: 'pairCls', fr: 'c' } },
      { output: { id: '5', re: { head: 1, tail: 2 }, ty: { head: 'Integer', tail: 'Integer' }, to: 'c' } },
    );
  });

  it("a named arg to an instance's Anything param: a function value and a Tuple", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'kNamedFn', fr: 'c' } },
      { output: { id: '1', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'kNamedTuple', fr: 'c' } },
      { output: { id: '2', re: { a: 1, b: 'x' }, ty: { a: 'Integer', b: 'Text' }, to: 'c' } },
    );
  });

  it('null as a List is refused: the empty List is []', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { asList: null }, ty: 'null', fr: 'c' } },
      { output: { id: '1', ex: { asList: 'as List[Integer]: got null' }, to: 'c' } },
      { input: { id: '2', op: { asList: [] }, ty: ['%t', 'List'], fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
    );
  });
});

// An actor of ours, built here, is one by what it is; a Text spelled as one is Text.
describe('an actor built here and a Text spelled as one', () => {
  const script = `
    Box = () -> *{ @get = () -> 1 }
    id = (x Anything) -> x
    @made = {
      b = Box()
      return b, id(b)
    }
    @spelled = { return "box/1", id("box/1") }
  `;

  it('the actor leaves as its address, the Text as Text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'made', fr: 'c' } },
      { output: { id: '1', re: ['#<:~Box:1>', '#<:~Box:1>'], ty: [':~Box', ':~Box'], to: 'c' } },
      { input: { id: '2', op: 'spelled', fr: 'c' } },
      { output: { id: '2', re: ['box/1', 'box/1'], ty: ['Text', 'Text'], to: 'c' } },
    );
  });
});
