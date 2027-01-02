import { expectBehavior } from '../helpers.js';

// `&g` of a class's construction param holding a function reaches the param's value, the binding in
// scope (`FnRef.reaches`), even where the file has a function of its name.
describe("a & of a class's param holding a function", () => {
  const script = `
    apply = (h (Integer) -> (Integer), n Integer) -> h(n)
    double = (n Integer) -> n * 2
    tr = (n Integer) -> n * 10
    B2 = (g (Integer) -> (Integer)) -> *{ @p = { return apply(&g, 3) } }
    B = (double (Integer) -> (Integer)) -> *{
      @p = { return apply(&double, 3) }
      @m = { return List.map([1, 2], &double) }
    }
    @viaG = { return B2(&tr).p() }
    @viaDouble = { return B(&tr).p() }
    @viaMap = { return B(&tr).m() }
  `;

  it('reaches the param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaG', fr: 'c' } },
      { output: { id: '1', re: 30, ty: 'Integer', to: 'c' } });
  });

  it("reaches the param, not the file's function of its name", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaDouble', fr: 'c' } },
      { output: { id: '1', re: 30, ty: 'Integer', to: 'c' } });
  });

  it("reaches the param given to a List's function", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaMap', fr: 'c' } },
      { output: { id: '1', re: [10, 20], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } });
  });
});
