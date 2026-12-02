import { expectBehavior } from '../helpers.js';

// A local function captures every name of its enclosing function it reads, whatever expression
// holds it: here interpolation, an index's key and a unary operand, beside a cell of the actor.
describe('a local function\'s captures', () => {
  const script = `
    n *Text = "a"
    @interpolated = (v Text) -> {
      g = (x Text) -> "#{x}#{v}#{n}"
      r Text = g("x")
      return r
    }
    @indexKey = (i Integer) -> {
      xs List[Integer] = [10, 20, 30]
      g = () -> xs[i]
      r Integer | null = g()
      return r
    }
    @negated = (k Integer) -> {
      g = () -> -k
      r Integer = g()
      return r
    }
  `;

  it('a name in interpolation', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['v'], 'interpolated'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['xva'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an index\'s key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'indexKey'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [20], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a unary operand', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'negated'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [-4], ty: ['Integer'], to: 'c' } },
    );
  });
});
