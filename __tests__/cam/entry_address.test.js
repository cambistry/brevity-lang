import { expectBehavior } from '../helpers.js';

// An actor reached by its address, here a param: `a[k]` is its entry's address,
// `./dir:[k]`. A read sends `$get` there and `a[k] <- v` sends `$set`.
// A key holding a colon is quoted, brackets and all.
// notes/bracket-access-2026-11-30.md, "On an actor".

const script = `
  @read = (a Actor, k Text) -> {
    x Text = a[k]
    return x
  }

  @write! = (a Actor, k Text, v Text) -> { a[k] <- v }
`;

describe('an entry of an actor reached by its address', () => {
  it('a read sends $get to the entry', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['#<./dir>', 'a/b'], 'read'], ty: [['*', 'Text']], from: 'c' } },
      { output: { id: '1', op: '$get', to: './dir:[a/b]', from: ':read' } },
      { input: { id: '1', re: ['x'], ty: ['Text'], from: './dir:[a/b]' } },
      { output: { id: '1', re: ['x'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a key with a colon is quoted', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['#<./dir>', 'a:b'], 'read'], ty: [['*', 'Text']], from: 'c' } },
      { output: { id: '1', op: '$get', to: "./dir:'[a:b]'", from: ':read' } },
      { input: { id: '1', re: ['y'], ty: ['Text'], from: "./dir:'[a:b]'" } },
      { output: { id: '1', re: ['y'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a write sends $set to the entry', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['#<./dir>', 'k', 'v'], 'write!'], ty: [['*', 'Text', 'Text']], from: 'c' } },
      { output: { id: '1', op: [['v'], '$set'], ty: [['Text']], to: './dir:[k]', from: ':write!' } },
      { input: { id: '1', re: ['#<:>'], ty: ['*'], from: './dir:[k]' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
    );
  });
});
