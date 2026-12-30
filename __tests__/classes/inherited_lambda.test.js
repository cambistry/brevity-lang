import { expectBehavior } from '../helpers.js';

// A lambda in a function a class inherits is the inheriting class's too: called in an instance of
// the subclass, it runs there, constructing its parent class by name or its own by \`class\`.
describe('a lambda in an inherited function', () => {
  const script = `
    Box = (n Integer) -> *{
      @who = { return "box" }
      @inLambda = { f = () -> Box(n + 1); c = f(); return c.who() }
      @inLambdaClass = { f = () -> class(n + 1); c = f(); return c.who() }
      @mapped = { return List.map([1, 2], (x Integer) -> x + n) }
    }
    Sub = Box ^ (n Integer) -> *{
      super(n)
      @who = { return "sub" }
    }
    Bare = Box ^ *{
      @who = { return "bare" }
    }
    @go = { s = Sub(1); return s.inLambda() }
    @goClass = { s = Sub(1); return s.inLambdaClass() }
    @bare = { s = Bare(1); return s.inLambda(), s.mapped() }
    @boxMapped = { b = Box(2); return b.mapped() }
  `;

  it('runs in the subclass, with and without a super call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', re: 'box', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'goClass', fr: 'c' } },
      { output: { id: '2', re: 'sub', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'bare', fr: 'c' } },
      { output: { id: '3', re: ['box', [2, 3]], ty: ['Text', ['%t', 'List', ['Integer', 'Integer']]], to: 'c' } },
      { input: { id: '4', op: 'boxMapped', fr: 'c' } },
      { output: { id: '4', re: [3, 4], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });
});
