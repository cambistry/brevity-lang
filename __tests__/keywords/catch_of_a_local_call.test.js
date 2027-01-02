import { expectBehavior } from '../helpers.js';

// A call through a local function value gives one value where one belongs: as a typed bind's
// `catch`'s value, by its block or its label, and written to a cell.
describe("a local function value's call as one value", () => {
  const script = `
    @val = (m Integer) -> {
      r Integer = catch #a {
        h = (j Integer) -> j * 10
        if (m > 9) #a(h(1))
        h(m)
      }
      return r
    }
    @operand = (m Integer) -> {
      r Integer = catch #a {
        h = (j Integer) -> j * 10
        if (m > 9) #a(h(1))
        h(m)
      }
      return r + 1
    }
    @written = (m Integer) -> {
      n *Integer = 0
      g = (j Integer) -> j + 100
      n <- g(m)
      return n
    }
  `;

  it("is the catch's block's value", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { val: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 30, ty: 'Integer', to: 'c' } });
  });

  it("is the value given to the catch's label", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { val: 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } });
  });

  it("is an operand, bound by the catch", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { operand: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 31, ty: 'Integer', to: 'c' } });
  });

  it('is written to a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { written: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 103, ty: 'Integer', to: 'c' } });
  });
});
