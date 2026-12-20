import { createActor } from '../helpers.js';

// A call to the actor's own function, as the arg of a call to another actor, passes its
// reply's one value: `Svc.count(cards(xs))` sends what `ys = cards(xs)` binds
// (kanban/bv/view/print.bv sends `Tickets.tickets(cardsOf(only, cols))` so). The function's
// value here is a cell read after a loop, which has no shape known before it runs. A List cell,
// and a List function's value of it, given as the one arg go as the List they hold.

const script = `
  use Svc = "svc"
  cards = (xs List[Text]) -> {
    out *List[Text] = []
    i *Integer = 0
    repeat while i < List.size(xs) {
      x = List.at(xs, i) as Text
      out <- List.concat(out, [x])
      i <- i + 1
    }
    out
  }
  @go = {
    n Integer = Svc.count(cards(["a", "b"]))
    return n
  }
  xs *List[Text] = ["a", "b"]
  @cell = {
    n Integer = Svc.count(xs)
    return n
  }
  @mapped = {
    n Integer = Svc.count(List.map(xs) (x Text) -> { x })
    return n
  }
`;
const remotes = [{ path: 'svc', service: { public: { count: [{ args: [['%t', 'List', ['Text']]], re: ['Integer'], writes: false }] } } }];

describe('an own call as the arg of a call to another actor', () => {
  it('sends its reply\'s one value', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'go', fr: 'c' } },
        { output: { id: '1', op: { count: ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']], to: 'svc', fr: ':go' } },
        { input: { id: '1', re: 2, ty: 'Integer' } },
        { output: { id: 'a', re: 2, ty: 'Integer', to: 'c' } },
      ],
    });
  });

  it('a List cell, and a List function\'s value of it, go as the List they hold', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'cell', fr: 'c' } },
        { output: { id: '1', op: { count: ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']], to: 'svc', fr: ':cell' } },
        { input: { id: '1', re: 2, ty: 'Integer' } },
        { output: { id: 'a', re: 2, ty: 'Integer', to: 'c' } },
        { input: { id: 'b', op: 'mapped', fr: 'c' } },
        { output: { id: '2', op: { count: ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']], to: 'svc', fr: ':mapped' } },
        { input: { id: '2', re: 2, ty: 'Integer' } },
        { output: { id: 'b', re: 2, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});
