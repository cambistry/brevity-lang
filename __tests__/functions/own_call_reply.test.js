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

// An own function's List of a type, as its caller reads it: a List of its values, whichever way
// the function made it, held and walked again.
const lists = `
  type Card(slug: Text)
  held *List[Card] = [Card(slug: "a")]
  with = (cards List[Card], slug Text) -> {
    c Card = Card(slug: slug)
    if List.size(cards) > 1 { List.map(cards) (x Card) -> { if x.slug == slug { c } else { x } } } else { List.append(cards, c) }
  }
  @add! = (slug Text) -> {
    cards List[Card] = held
    held <- if slug == "" { cards } else { with(cards, slug) }
    slugs = List.map(held) (x Card) -> { x.slug }
    return slugs
  }
`;

describe('an own function\'s List of a type, read by its caller', () => {
  it('made by appending, and by mapping', async () => {
    await expectBehavior(lists,
      { input: { id: '1', op: [['b'], 'add!'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [['a', 'b']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });
});
