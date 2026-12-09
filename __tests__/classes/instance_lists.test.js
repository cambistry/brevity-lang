import { expectBehavior } from '../helpers.js';

// A class's function that maps its held instances' calls replies a List, passed on by the file
// actor as it is: an array on the wire, on every target.
describe('a List mapped from instance calls in a class', () => {
  const script = `
    P = *(@name: Text) -> {
      links *List[L] = []
      @label = { name }
      @meet! = (o P) -> { links <- List.append(links, L(o)) }
      @names = { List.map(links) (l L) -> { l.name() } }
      @ups = { List.map(links) (l L) -> { l.isUp() } }
    }
    L = *(peer P) -> {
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
      { input: { id: '1', op: 'link!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'names', from: 'c' } },
      { output: { id: '2', re: [['b', 'c']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      { input: { id: '3', op: 'ups', from: 'c' } },
      { output: { id: '3', re: [[true, true]], ty: [['%t', 'List', ['Boolean']]], to: 'c' } },
    );
  });
});

// A lambda over a List of instances whose value is a call on one: the call's one value, whether
// the param is the class, `Actor` or `Anything`, the call the whole value or an operand.
describe('a List function over instances, its lambda calling each', () => {
  const script = `
    @Box = *{ @who = { return "public" } }
    @mapped = {
      cls List[Text] = List.map([@Box()], (b @Box) -> b.who())
      act List[Text] = List.map([@Box()], (b Actor) -> b.who())
      any List[Text] = List.map([@Box()], (b Anything) -> b.who())
      blk List[Text] = List.map([@Box()], (b Actor) -> {
        b.who()
      })
      return cls, act, any, blk
    }
    @kept = {
      cls List[@Box] = List.filter([@Box()], (b @Box) -> b.who() == "public")
      act List[Actor] = List.filter([@Box()], (b Actor) -> b.who() == "public")
      any List[Anything] = List.filter([@Box()], (b Anything) -> b.who() == "public")
      found @Box | null = List.find([@Box()], (b Actor) -> b.who() == "public")
      return List.size(cls), List.size(act), List.size(any), found != null
    }
  `;

  it('mapped, by the class, Actor, Anything, and a block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapped', from: 'c' } },
      { output: { id: '1', re: [['public'], ['public'], ['public'], ['public']], ty: [['%t', 'List', ['Text']], ['%t', 'List', ['Text']], ['%t', 'List', ['Text']], ['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('filtered, by the class, Actor and Anything, and found', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'kept', from: 'c' } },
      { output: { id: '1', re: [1, 1, 1, true], ty: ['Integer', 'Integer', 'Integer', 'Boolean'], to: 'c' } },
    );
  });
});
