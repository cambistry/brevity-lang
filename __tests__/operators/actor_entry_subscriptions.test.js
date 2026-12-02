import { expectBehavior } from '../helpers.js';

// `$sub` at an entry's address: the first reply is the entry, read by its `@[key]`.
// When the actor's `set @[key]` runs for that key, each of its subscribers gets the
// entry read again. A change by any other path sends nothing.
// notes/bracket-access-2026-11-30.md; kanban ticket an-actor-s-entry-as-an-address-value.

describe('an actor\'s entry, subscribed to on the wire', () => {
  const script = `
    @log *List[Text] = []
    @[key Text] = {
      n Integer = List.size(@log)
      return "#{key}:#{n}"
    }
    set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
    @clear! = { @log <- [] }
  `;

  it('the first reply is the entry', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':[k]', from: 'c' } },
      { output: { id: '1', re: ['k:0'], ty: ['Text'], to: 'c', from: ':[k]' } },
    );
  });

  it('a set at its key tells it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':[k]', from: 'c' } },
      { output: { id: '1', re: ['k:0'], ty: ['Text'], to: 'c', from: ':[k]' } },
      { input: { id: '2', op: [['w'], '$set'], ty: [['Text']], to: ':[k]', from: 'c' } },
      { output: { id: '1', re: ['k:1'], ty: ['Text'], to: 'c', from: ':[k]' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c', from: ':[k]' } },
    );
  });

  it('a set at another key, or a change by another path, sends nothing', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':[k]', from: 'c' } },
      { output: { id: '1', re: ['k:0'], ty: ['Text'], to: 'c', from: ':[k]' } },
      { input: { id: '2', op: [['v'], '$set'], ty: [['Text']], to: ':[j]', from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c', from: ':[j]' } },
      { input: { id: '3', op: 'clear!', from: 'c' } },
      { output: { id: '3', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '4', op: '$get', to: ':[k]', from: 'c' } },
      { output: { id: '4', re: ['k:0'], ty: ['Text'], to: 'c', from: ':[k]' } },
    );
  });
});

// \`sub c[k]\` from the actor that made \`c\`: the entry now, and again after each
// \`c[k] <- v\` at that key.
describe('an actor\'s entry, subscribed to by the actor that made it', () => {
  const script = `
    C = *{
      @log *List[Text] = []
      @[key Text] = {
        n Integer = List.size(@log)
        return "#{key}:#{n}"
      }
      set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
    }
    c = C()
    last *Text = ""
    @watch. = (k Text) -> { sub c[k], (v Text) -> { last <- v } }
    @put! = (k Text, v Text) -> { c[k] <- v }
    @last = () -> :last as Text
  `;

  it('the entry now', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['k'], 'watch.'], ty: [['Text']], from: 'c' } },
      { input: { id: '2', op: 'last', from: 'c' } },
      { output: { id: '2', re: [{ last: 'k:0' }], ty: [{ last: 'Text' }], to: 'c' } },
    );
  });

  it('again after a write at its key, and not after one at another', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['k'], 'watch.'], ty: [['Text']], from: 'c' } },
      { input: { id: '2', op: [['k', 'v'], 'put!'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '3', op: 'last', from: 'c' } },
      { output: { id: '3', re: [{ last: 'k:1' }], ty: [{ last: 'Text' }], to: 'c' } },
      { input: { id: '4', op: [['j', 'w'], 'put!'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '4', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '5', op: 'last', from: 'c' } },
      { output: { id: '5', re: [{ last: 'k:1' }], ty: [{ last: 'Text' }], to: 'c' } },
    );
  });
});

