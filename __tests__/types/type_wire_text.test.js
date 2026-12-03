import { expectBehavior } from '../helpers.js';

// On the wire a Text's `\` is `\\` and its `#<` is `\#<` (notes/opre-text-and-addresses-2026-11-27.md),
// in a typed value's fields as in a Text alone: escaped going out, plain once in.
describe('a typed value\'s Text fields on the wire', () => {
  const script = `
    type Note(title: Text)
    @make = (t Text) -> Note(title: t)
    @title = (n Note) -> {
      :title = n
      return title
    }
  `;

  it('go out escaped', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a\\\\b \\#<c'], 'make'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [[{ title: 'a\\\\b \\#<c' }]], ty: [':Note'], to: 'c' } },
    );
  });

  it('come in plain', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[{ title: 'a\\\\b \\#<c' }]], 'title'], ty: [[':Note']], from: 'c' } },
      { output: { id: '1', re: ['a\\\\b \\#<c'], ty: ['Text'], to: 'c' } },
    );
  });
});
