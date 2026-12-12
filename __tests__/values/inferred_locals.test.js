import { expectBehavior } from '../helpers.js';

// A local bound with no type takes its value's static type: a call's reply type, a field's
// type, a List function's result. It is decoded and tagged as one with the type written.
describe('a local bound with no type, as its value is typed', () => {
  const script = `
    term Column(slug: Text, n: Integer)
    nums = () -> [1, 2, 3]
    count = () -> 3
    pick = () -> Column(slug: "b", n: 2)
    Echo = *{ @twice = (t Text) -> t + t }

    @list = {
      xs = nums()
      return xs
    }
    @int = {
      n = count()
      m Integer = n + 1
      return m, n
    }
    @field = {
      c Column = Column(slug: "a", n: 1)
      s = c.slug
      return s
    }
    @sent = {
      e = Echo()
      c Column = pick()
      s = c.slug
      t Text = e.twice(s)
      return t
    }
    @mapped = {
      ys = List.map(nums()) (x Integer) -> x * 2
      return ys
    }
    @filtered = {
      ws = List.filter(["a", "bb", "c"]) (w Text) -> Text.size(w) == 1
      return ws
    }
  `;

  it('a List an own function replies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'list', from: 'c' } },
      { output: { id: '1', re: [1, 2, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });

  it('an Integer an own function replies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'int', from: 'c' } },
      { output: { id: '1', re: [4, 3], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a field of a typed value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'field', from: 'c' } },
      { output: { id: '1', re: 'a', ty: 'Text', to: 'c' } },
    );
  });

  it('a field sent on to an actor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sent', from: 'c' } },
      { output: { id: '1', re: 'bb', ty: 'Text', to: 'c' } },
    );
  });

  it('what a List function gives', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapped', from: 'c' } },
      { output: { id: '1', re: [2, 4, 6], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'filtered', from: 'c' } },
      { output: { id: '2', re: ['a', 'c'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });
});
