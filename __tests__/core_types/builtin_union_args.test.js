import { expectBehavior } from '../helpers.js';

// A builtin's typed param takes a union by its `as`; a null is judged where a guard is seen.
describe("a builtin's typed param, given a union", () => {
  const script = `
    @sizeAs = (v Text | Integer) -> Text.size(v as Text)
    @guarded = (v Text?) -> if (v != null) Text.size(v) else 0
  `;

  it('by its as', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sizeAs: 'abc' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a Text that may be null, guarded', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { guarded: 'ab' }, ty: 'Text', fr: 'c' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 'c' } },
    );
  });
});
