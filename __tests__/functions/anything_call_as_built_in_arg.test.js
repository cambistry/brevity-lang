import { expectBehavior } from '../helpers.js';

// A call replying Anything (a `Function`'s, given a lambda) as a built-in's arg is its one value,
// read as Anything, as it is when bound first: `Text.size(run(() -> "xbbx"))` is
// `Text.size(r)` of `r Text = run(() -> "xbbx")`.

const script = `
  run = (f Function) -> { return f() }
  @size = () -> Text.size(run(() -> "xbbx"))
  @upper = () -> Text.upper(run(() -> "xbbx"))
  @count = () -> List.size(run(() -> [1, 2, 3]))
  @bound = () -> {
    r Text = run(() -> "xbbx")
    return Text.size(r)
  }
`;

describe('a call replying Anything as a built-in\'s arg', () => {
  it('is its one value to Text.size', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'size', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('is its one value to a Text method', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'upper', fr: 'c' } },
      { output: { id: '1', re: 'XBBX', ty: 'Text', to: 'c' } },
    );
  });

  it('is its one value, a List, to List.size', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'count', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('is the value it is when bound first', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bound', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });
});
