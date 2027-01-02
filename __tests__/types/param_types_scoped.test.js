import { expectBehavior } from '../helpers.js';

// A function's params' types are its own: `@a`'s `x Integer` is no type of a later function's
// `x`, a lambda's param or its own, held as `Anything` and asked for its `Integer`.
describe("a param's type, in its function only", () => {
  const script = `
    One = () -> *{
      as Integer = () -> 1
    }
    @a = (x Integer) -> { return x + 1 }
    @inLambda = {
      f = (x Anything) -> {
        n Integer = x
        return n
      }
      return f(One())
    }
    @later = (x Anything) -> {
      n Integer = x
      return n + 1
    }
  `;

  it("a lambda's Anything param holding an actor is asked, and a later function's param read as its own", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambda', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { later: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { a: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
    );
  });
});
