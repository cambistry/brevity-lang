import { expectBehavior } from '../helpers.js';

// A class's function that maps its held instances' calls replies a List, passed on by the file
// actor as it is: an array on the wire, on every target.
describe('a List mapped from instance calls in a class', () => {
  const script = `
    P = (@name: Text) -> *{
      links *List[L] = []
      @label = { name }
      @meet! = (o P) -> { links <- List.append(links, L(o)) }
      @names = { List.map(links) (l L) -> { l.name() } }
      @ups = { List.map(links) (l L) -> { l.isUp() } }
    }
    L = (peer P) -> *{
      up *Boolean = true
      @name = { peer.label() }
      @isUp = { up }
    }
    a = P(name: "a")
    b = P(name: "b")
    c = P(name: "c")
    @link! = {
      a.meet!(b)
      a.meet!(c)
    }
    @names = { a.names() }
    @ups = { a.ups() }
  `;

  it('their names, and whether each is up', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'link!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'names', fr: 'c' } },
      { output: { id: '2', re: ['b', 'c'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '3', op: 'ups', fr: 'c' } },
      { output: { id: '3', re: [true, true], ty: ['%t', 'List', ['Boolean', 'Boolean']], to: 'c' } },
    );
  });
});

// A lambda over a List of instances whose value is a call on one: the call's one value, whether
// the param is the class, or `Actor` or `Anything` coerced to it (notes/a-send-needs-a-shape-2026-12-29.md),
// the call the whole value or an operand.
describe('a List function over instances, its lambda calling each', () => {
  const script = `
    @Box = () -> *{ @who = { return "public" } }
    @mapped = {
      cls List[Text] = List.map([@Box()], (b @Box) -> b.who())
      act List[Text] = List.map([@Box()], (b Actor) -> (b as @Box).who())
      any List[Text] = List.map([@Box()], (b Anything) -> (b as @Box).who())
      blk List[Text] = List.map([@Box()], (b Actor) -> {
        (b as @Box).who()
      })
      return cls, act, any, blk
    }
    @kept = {
      cls List[@Box] = List.filter([@Box()], (b @Box) -> b.who() == "public")
      act List[Actor] = List.filter([@Box()], (b Actor) -> (b as @Box).who() == "public")
      any List[Anything] = List.filter([@Box()], (b Anything) -> (b as @Box).who() == "public")
      found @Box | null = List.find([@Box()], (b Actor) -> (b as @Box).who() == "public")
      return List.size(cls), List.size(act), List.size(any), found != null
    }
    @concatMapped = {
      xs List[Text] = List.map([@Box()], (b Actor) -> (b as @Box).who() + "!")
      return xs
    }
    bodyActor = (b Actor) -> {
      t Text = (b as @Box).who() + "!"
      return t
    }
    bodyClass = (b @Box) -> {
      t Text = b.who() + "!"
      return t
    }
    @concatBodies = { return bodyActor(@Box()), bodyClass(@Box()) }
    @concatLocal = {
      b = @Box()
      t Text = "<" + b.who()
      return t
    }
    twoActor = (b Actor) -> {
      t Text = (b as @Box).who() + (b as @Box).who()
      return t
    }
    twoClass = (b @Box) -> {
      t Text = b.who() + b.who()
      return t
    }
    @concatTwo = {
      b = @Box()
      t Text = b.who() + b.who()
      g = () -> {
        u Text = b.who() + b.who()
        return u
      }
      xs List[Text] = List.map([b], (c Actor) -> (c as @Box).who() + (c as @Box).who())
      return t, twoActor(b), twoClass(b), g(), xs
    }
  `;

  it('mapped, by the class, Actor, Anything, and a block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapped', fr: 'c' } },
      { output: { id: '1', re: ['public', 'public', 'public', 'public'], ty: [['%t', 'List', 'Text'], ['%t', 'List', 'Text'], ['%t', 'List', 'Text'], ['%t', 'List', 'Text']], to: 'c' } },
    );
  });

  it('a call on each as an operand of a concat: in a map, on an Actor param and a class\'s, on a local, either side', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'concatMapped', fr: 'c' } },
      { output: { id: '1', re: 'public!', ty: ['%t', 'List', 'Text'], to: 'c' } },
      { input: { id: '2', op: 'concatBodies', fr: 'c' } },
      { output: { id: '2', re: ['public!', 'public!'], ty: ['Text', 'Text'], to: 'c' } },
      { input: { id: '3', op: 'concatLocal', fr: 'c' } },
      { output: { id: '3', re: '<public', ty: 'Text', to: 'c' } },
    );
  });

  it('a concat of two calls on one: on a local, an Actor param and a class\'s, in a lambda and a map', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'concatTwo', fr: 'c' } },
      { output: { id: '1', re: ['publicpublic', 'publicpublic', 'publicpublic', 'publicpublic', 'publicpublic'], ty: ['Text', 'Text', 'Text', 'Text', ['%t', 'List', 'Text']], to: 'c' } },
    );
  });

  it('filtered, by the class, Actor and Anything, and found', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'kept', fr: 'c' } },
      { output: { id: '1', re: [1, 1, 1, true], ty: ['Integer', 'Integer', 'Integer', 'Boolean'], to: 'c' } },
    );
  });
});
