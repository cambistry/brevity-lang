import { expectBehavior } from '../helpers.js';

// A handler that returns its own function's result replies that result in its wire form,
// tagged with the type the function gives, as it replies a value bound first.

const script = `
  type Point(Integer, Integer)
  type Ticket(status: Text, n: Integer)
  first = (p Point) -> { return p }
  parts = (t Text) -> Text.split(t, ",")
  open = () -> Ticket(status: "open", n: 1)
  @point = {
    q = Point(6, 6)
    return first(q)
  }
  @list = {
    return parts("a,b")
  }
  @ticket = () -> open()
`;

describe('a reply of an own function\'s call', () => {
  it('a value of a type, in its wire form', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'point', from: 'c' } },
      { output: { id: '1', re: [[6, 6]], ty: [':Point'], to: 'c' } },
    );
  });

  it('a List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'list', from: 'c' } },
      { output: { id: '1', re: [['a', 'b']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('a value of named fields', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ticket', from: 'c' } },
      { output: { id: '1', re: [[{ status: 'open', n: 1 }]], ty: [':Ticket'], to: 'c' } },
    );
  });
});
