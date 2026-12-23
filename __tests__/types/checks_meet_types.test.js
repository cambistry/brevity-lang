import { expectBehavior, compileSource } from '../helpers.js';

// Every value is typed, so a bind's check judges each one: a value that mentions a call, a name
// a destructure gave. A slot written `Anything` destructures as any typed slot does.
describe('a bind checked against its value\'s type', () => {
  it('a lambda\'s param shadows a name a destructure gave', () => {
    expect(() => compileSource(`
      pair = () -> { return 1, "x" }
      @go = {
        a, b = pair()
        f = (a Text) -> {
          t Text = a
          return t
        }
        f("y")
      }
    `)).not.toThrow();
  });

  it('a slot lambda\'s param shadows a name a destructure gave', () => {
    expect(() => compileSource(`
      pair = () -> { return 1, "x" }
      @go = {
        a, b = pair()
        ys List[Text] = List.map(["p"], (a Text) -> {
          t Text = a
          t
        })
        n Integer = reduce 0, [1], (a Integer, x Integer) -> a + x
        return ys, n
      }
    `)).not.toThrow();
  });
});

describe('a destructure of a slot written Anything', () => {
  const script = `
    f = () -> {
      r Anything = 1
      return r, 2
    }
    @go = {
      a, b = f()
      return b
    }
  `;

  it('takes the slots', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });
});
