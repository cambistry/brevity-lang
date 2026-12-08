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
