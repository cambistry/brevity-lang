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
      { input: { id: '1', op: { interpolated: 'v' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 'xva', ty: 'Text', to: 'c' } },
    );
  });

  it('an index\'s key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { indexKey: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 20, ty: 'Integer', to: 'c' } },
    );
  });

  it('a unary operand', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { negated: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: -4, ty: 'Integer', to: 'c' } },
    );
  });
});

// A cell a function value captures is read as it is when the function runs: set after the
// function is made, held past the call that made it (a-closure-construction-is-one-node decision
// 4). Each handler's \`g\` is its own, made inline or as a value of its own.
describe('a captured cell', () => {
  const script = `
    @negated = {
      c *Integer = 1
      g = () -> -c
      c <- 8
      r Integer = g()
      return r
    }
    @inCall = {
      c *Integer = 1
      g = () -> List.size([c]) + c
      c <- 8
      r Integer = g()
      return r
    }
    held *() -> (Integer) = () -> 0
    @hold! = {
      c *Integer = 1
      held <- () -> List.size([c]) + c
      c <- 4
    }
    @callHeld = { return held() }
  `;

  it('set after the function is made: a unary operand, a call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'negated', fr: 'c' } },
      { output: { id: '1', re: -8, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inCall', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it('held past the call that made it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'hold!', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', to: 'c' }) },
      { input: { id: '2', op: 'callHeld', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});
