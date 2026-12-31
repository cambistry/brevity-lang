import { expectBehavior } from '../helpers.js';

// A coercion's interface is read as a service document is, wherever the coercion stands
// (notes/a-send-needs-a-shape-2026-12-29.md): at file level, its entry's reply is one value.
describe("a coercion's interface at file level", () => {
  const script = `
    pass = (x Anything) -> x
    @Box = (n Integer) -> *{ @get = () -> { return n } }
    fl = pass(@Box(11)) as { get () -> (Integer) }
    @fileLevel = { return fl.get() + 1 }
  `;

  it("replies the entry's one value", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fileLevel', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } },
    );
  });
});
