import { expectBehavior } from '../helpers.js';

// An actor reached by its address, here a param: `a[k]` is its entry's address,
// `./dir:[k]`. A read sends `$get` there; `a[k] <- v` sends `$set.` and goes on, and
// `a[k] <-- v` sends `$set` and waits for the entry's address (notes/writes-are-one-way-2026-12-07.md).
// A key holding a colon is quoted, brackets and all.
// notes/bracket-access-2026-11-30.md, "On an actor".

const script = `
  @read = (a Actor, k Text) -> {
    x Text = a[k]
    return x
  }

  @write! = (a Actor, k Text, v Text) -> { a[k] <- v }
  @writeWaits! = (a Actor, k Text, v Text) -> { a[k] <-- v }
`;

describe('an entry of an actor reached by its address', () => {
  it('a read sends $get to the entry', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { read: ['#<./dir>', 'a/b'] }, ty: ['*', 'Text'], fr: 'c' } },
      { output: { id: '1', op: '$get', to: './dir:[a/b]', fr: ':read' } },
      { input: { id: '1', re: 'x', ty: 'Text', fr: './dir:[a/b]' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it('a key with a colon is quoted', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { read: ['#<./dir>', 'a:b'] }, ty: ['*', 'Text'], fr: 'c' } },
      { output: { id: '1', op: '$get', to: "./dir:'[a:b]'", fr: ':read' } },
      { input: { id: '1', re: 'y', ty: 'Text', fr: "./dir:'[a:b]'" } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('a write sends $set. to the entry, and goes on', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'write!': ['#<./dir>', 'k', 'v'] }, ty: ['*', 'Text', 'Text'], fr: 'c' } },
      { output: { id: '1', op: { '$set.': 'v' }, ty: 'Text', to: './dir:[k]', fr: ':write!' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('a write that waits sends $set, and goes on at its reply, the entry\'s address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'writeWaits!': ['#<./dir>', 'k', 'v'] }, ty: ['*', 'Text', 'Text'], fr: 'c' } },
      { output: { id: '1', op: { $set: 'v' }, ty: 'Text', to: './dir:[k]', fr: ':writeWaits!' } },
      { input: { id: '1', re: '#<./dir:[k]>', ty: '*Text', fr: './dir:[k]' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });
});
