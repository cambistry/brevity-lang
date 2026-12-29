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
    g = (k Integer) -> k + 1
    idN = (x: Anything) -> x
    call = (f Anything, n Integer) -> {
      h = f as (Integer) -> (Integer)
      return h(n)
    }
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
    @lam = { return id((k Integer) -> k + 1) }
    @lamN = { return idN(x: (t Text) -> t) }
    @capCall = (m Integer) -> { return call((k Integer) -> k + m, 2) }
    Out = () -> *{
      @lam = { return id((k Integer) -> k) }
      @lamN = { return idN(x: (t Text) -> t) }
      @blob = (b Blob) -> id(b)
    }
    @outLam = {
      o = Out()
      return o.lam()
    }
    @outLamN = {
      o = Out()
      return o.lamN()
    }
    @outBlob = (b Blob) -> {
      o = Out()
      return o.blob(b)
    }
    Box3 = () -> *{
      @put = (x Anything) -> x
      @putK = (k: Anything) -> k
      keep = (x Anything) -> x
    }
    Sub3 = Box3 ^ *{
      @z = 1
      @inner = { return keep(&dbl) }
      @innerLam = { return keep((n Integer) -> n + 1) }
      dbl = (n Integer) -> n * 3
    }
    Sub4 = Sub3 ^ *{ @y = 2 }
    @sub = {
      b = Sub3()
      return b.put(&g)
    }
    @subK = {
      b = Sub3()
      return b.putK(k: &g)
    }
    @sub2 = {
      b = Sub4()
      return b.put(&g)
    }
    @subLam = {
      b = Sub3()
      return b.put((n Integer) -> n + 1)
    }
    @subIn = {
      b = Sub3()
      return b.inner()
    }
    @subInLam = {
      b = Sub3()
      return b.innerLam()
    }
    @localRef = {
      f = (n Integer) -> n + 1
      return id(&f)
    }
    @localCall = {
      f = (n Integer) -> n + 1
      return call(&f, 4)
    }
    viaParam = (f (Integer) -> (Integer)) -> id(&f)
    callParam = (f (Integer) -> (Integer)) -> call(&f, 4)
    @viaParam = { return viaParam(&g) }
    @callParam = { return callParam((k Integer) -> k + 1) }
    @namedBack = {
      given = idN(x: (k Integer) -> k + 1)
      back = given as (Integer) -> (Integer)
      return back(4)
    }
    @namedWrites = {
      m *Integer = 1
      given = idN(x: (k Integer) -> { m <- m + k; return m })
      back = given as (Integer) -> (Integer)
      return back(4)
    }
    @one = { return id(Q(3)) }
    @two = { return id(P(x: 1, y: 2)) }
    @pair = { return (head: 1, tail: 2) }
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

    @dFn = {
      b = Box2()
      b.put(&g)...
      return b.get()
    }
    @kFn = {
      b = Box2()
      b.keep!(&g)
      return b.get()
    }
    @kLam = {
      b = Box2()
      b.keep!((k Integer) -> k)
      return b.get()
    }
    @kNamedLam = {
      b = Box2()
      b.keepN!(x: (k Integer) -> k)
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

  it('a function value written there: to a positional, a named, an instance\'s, from a class to the file\'s; called back', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lam', fr: 'c' } },
      { output: { id: '1', re: '#<:lam:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'lamN', fr: 'c' } },
      { output: { id: '2', re: '#<:lamN:@0>', ty: ['%f', { args: ['Text'], re: ['Text'], writes: false }], to: 'c' } },
      { input: { id: '3', op: 'kLam', fr: 'c' } },
      { output: { id: '3', re: '#<:kLam:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '4', op: 'kNamedLam', fr: 'c' } },
      { output: { id: '4', re: '#<:kNamedLam:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '5', op: { capCall: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'outLam', fr: 'c' } },
      { output: { id: '6', re: '#<:~Out:1:lam:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '7', op: 'outLamN', fr: 'c' } },
      { output: { id: '7', re: '#<:~Out:2:lamN:@0>', ty: ['%f', { args: ['Text'], re: ['Text'], writes: false }], to: 'c' } },
      { input: { id: '8', op: { outBlob: 'aGk=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '8', re: 'aGk=', ty: 'Blob', to: 'c' } },
    );
  });

  it("a function given to an inherited function, its own or a lambda, a level up or two; a local's reference, called back", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sub', fr: 'c' } },
      { output: { id: '1', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'subK', fr: 'c' } },
      { output: { id: '2', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '3', op: 'sub2', fr: 'c' } },
      { output: { id: '3', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '4', op: 'subLam', fr: 'c' } },
      { output: { id: '4', re: '#<:subLam:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '5', op: 'subIn', fr: 'c' } },
      { output: { id: '5', re: '#<:~Sub3:4:~dbl>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '6', op: 'subInLam', fr: 'c' } },
      { output: { id: '6', re: '#<:~Sub3:5:innerLam:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '7', op: 'localRef', fr: 'c' } },
      { output: { id: '7', re: '#<:localRef:f>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '8', op: 'localCall', fr: 'c' } },
      { output: { id: '8', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it("a function param's reference given on: an own function's, and a lambda's, called back", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaParam', fr: 'c' } },
      { output: { id: '1', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'callParam', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda given as a named arg, called back through as: one value, and one writing a cell of the body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'namedBack', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'namedWrites', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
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

  it('a term of one field and of two, and a Tuple named as a List cell is, replied whole', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one', fr: 'c' } },
      { output: { id: '1', re: 3, ty: ':Q', to: 'c' } },
      { input: { id: '2', op: 'two', fr: 'c' } },
      { output: { id: '2', re: { x: 1, y: 2 }, ty: ':P', to: 'c' } },
      { input: { id: '3', op: 'pair', fr: 'c' } },
      { output: { id: '3', re: { head: 1, tail: 2 }, ty: { head: 'Integer', tail: 'Integer' }, to: 'c' } },
    );
  });

  it("a function value given to an instance's Anything param: launched, called, bound; replied back", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'dFn', fr: 'c' } },
      { output: { id: '1', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '3', op: 'kFn', fr: 'c' } },
      { output: { id: '3', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
    );
  });

  it("a named arg to an instance's Anything param: a function value", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'kNamedFn', fr: 'c' } },
      { output: { id: '1', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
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
