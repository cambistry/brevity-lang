import { expectBehavior } from '../helpers.js';

// A built-in's pattern, a Text or a regex, chosen by an `if`: each choice is a call of its own form
// (src/regex_patterns.js), its args run once, in the order written.
describe("a builtin's pattern, a Text or a Regex", () => {
  const script = `
    @pattern = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else /b+/)
    @replaced = (t Text, n Integer) -> Text.replace(t, if (n > 1) "x" else if (n > 0) "b" else /b+/, "-")
    log *Text = ""
    first! = () -> {
      log <- log + "first "
      return "xbbx"
    }
    check! = () -> {
      log <- log + "check "
      return false
    }
    @order! = {
      r Boolean = Text.contains(first!(), if (check!()) "a" else /b+/)
      return (r, log)
    }
  `;

  it('either, as it runs', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { pattern: ['xbbx', false] }, ty: ['Text', 'Boolean'], fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: { pattern: ['xbbx', true] }, ty: ['Text', 'Boolean'], fr: 'c' } },
      { output: { id: '3', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '4', op: { replaced: ['xbbx', 2] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '4', re: '-bb-', ty: 'Text', to: 'c' } },
      { input: { id: '5', op: { replaced: ['xbbx', 1] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '5', re: 'x--x', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: { replaced: ['xbbx', 0] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '6', re: 'x-x', ty: 'Text', to: 'c' } },
    );
  });

  it('runs each arg once, in the order written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'order!', fr: 'c' } },
      { output: { id: '1', re: [true, 'first check '], ty: ['Boolean', 'Text'], to: 'c' } },
    );
  });
});
