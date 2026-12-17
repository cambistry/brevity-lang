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
    @pairThrough = { return id((head: 1, tail: 2)) }
    @blobEq = {
      a Blob = "x" as Blob
      b Blob = "x" as Blob
      c Blob = "y" as Blob
      return a == b, a == c
    }
    @union = (v Text | Blob) -> v
    @held = (a Actor) -> { return [a, a] }
    @sameActor = (a Actor, b Actor) -> { return a == b }
    @asList = (x Anything) -> {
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
      { input: { id: '1', op: [['#<abc>'], 'actor'], ty: '*', fr: 'c' } },
      { output: { id: '1', re: '#<abc>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'blob', fr: 'c' } },
      { output: { id: '2', re: 'hel', ty: 'Blob', to: 'c' } },
      { input: { id: '3', op: 'fn', fr: 'c' } },
      { output: { id: '3', re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
    );
  });

  it('an actor held by its address in a typed slot: in a List, equal by its address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['#<abc>'], 'held'], ty: '*', fr: 'c' } },
      { output: { id: '1', re: ['#<abc>', '#<abc>'], ty: ['%t', 'List', ['*', '*']], to: 'c' } },
      { input: { id: '2', op: [['#<abc>', '#<abc>'], 'sameActor'], ty: ['*', '*'], fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: [['#<abc>', '#<x>'], 'sameActor'], ty: ['*', '*'], fr: 'c' } },
      { output: { id: '3', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('a Blob equal by its bytes, and a Blob into a union slot', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blobEq', fr: 'c' } },
      { output: { id: '1', re: [true, false], ty: ['Boolean', 'Boolean'], to: 'c' } },
      { input: { id: '2', op: [['hi'], 'union'], ty: 'Blob', fr: 'c' } },
      { output: { id: '2', re: 'hi', ty: 'Blob', to: 'c' } },
      { input: { id: '3', op: [['hi'], 'union'], ty: 'Text', fr: 'c' } },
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

  it('null as a List is refused: the empty List is []', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[null], 'asList'], ty: 'null', fr: 'c' } },
      { output: { id: '1', ex: { asList: 'as List[Integer]: got null' }, to: 'c' } },
      { input: { id: '2', op: [[[]], 'asList'], ty: ['%t', 'List'], fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
    );
  });
});

// An actor of ours, built here, is one by what it is; a Text spelled as one is Text.
describe('an actor built here and a Text spelled as one', () => {
  const script = `
    Box = *{ @get = () -> 1 }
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
