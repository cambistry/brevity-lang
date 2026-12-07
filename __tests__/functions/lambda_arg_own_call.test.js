import { expectBehavior } from '../helpers.js';

// A local lambda called with its actor's own function's value takes it as its param's type, as
// it takes a typed local's.

describe('a lambda given a call of its actor\'s function', () => {
  const script = `
    h = (n Integer) -> n + 1
    t = (s Text) -> "<#{s}>"
    @go = (n Integer) -> {
      f = (j Integer) -> j * 2
      r Integer = f(h(n))
      r
    }
    @bound = (n Integer) -> {
      f = (j Integer) -> j * 2
      r = f(h(n))
      return r
    }
    @text = (s Text) -> {
      g = (u Text) -> "#{u}!"
      r Text = g(t(s))
      r
    }
  `;

  it('takes the value as its param\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'go'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [8], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: [[3], 'bound'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: [8], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [['a'], 'text'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: ['<a>!'], ty: ['Text'], to: 'c' } },
    );
  });
});
