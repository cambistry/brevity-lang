import { compileSource, expectBehavior } from '../helpers.js';

// `<-` is one-way: it sends the write and goes on. `<--` (`<||` for an update) writes and
// waits for its ack, as does a write whose value is used (`_ = c <- n`, a typed function's
// tail, `(c <- n)` as a replying body's last line). On the actor's own cells both are the
// same. The wire forms are in cam/entry_address and operators/actor_entries.
// notes/writes-are-one-way-2026-12-07.md.

describe('a write, one-way or waited on', () => {
  const script = `
    total *Integer = 0
    @neg! = (n Integer) -> { total <- -n }
    @own! = (n Integer) -> { total <-- n }
    @total = { return total }

    Person = *() -->
      name *Text = "anonymous"
      update = (name: n Text) -> name <- n
      @get = () -->
        return name: name
      end @get
    end Person

    @renamed = () -->
      a = *Person()
      a <|| name: "Somebody"
      :name Text = a.get()
      return :name
    end @renamed

    @W = *{
      @send! = (n Integer) -> { total <- n }
      @waits! = (n Integer) -> { total <-- n }
      @used! = (n Integer) -> { _ = total <- n }
      @tail! = (n Integer) : Integer -> total <- n + 1
      @last! = (n Integer) : Integer -> {
        m Integer = n * 2
        (total <- m)
      }
    }
  `;

  it('on the actor\'s own cell: `c <- -n` negates, and `<--` writes as `<-` does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'neg!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [-5], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: [[7], 'own!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '4', op: 'total', from: 'c' } },
      { output: { id: '4', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('an update that waits, `<||`, on an actor held in a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'renamed', from: 'c' } },
      { output: { id: '1', re: [{ name: 'Somebody' }], ty: [{ name: 'Text' }], to: 'c' } },
    );
  });

  it('on an enclosing actor\'s cell, each form lands, and a typed tail replies the cell\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':W', from: 'c' } },
      { output: { id: '1', re: ['#<:W:1>'], ty: [':W'], to: 'c', from: ':W' } },
      { input: { id: '2', op: [[1], 'send!'], ty: [['Integer']], to: ':W:1', from: 'c' } },
      { output: { id: '2', re: ['#<:W:1>'], ty: [':W'], to: 'c', from: ':W:1' } },
      { input: { id: '3', op: 'total', from: 'c' } },
      { output: { id: '3', re: [1], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: [[2], 'waits!'], ty: [['Integer']], to: ':W:1', from: 'c' } },
      { output: { id: '4', re: ['#<:W:1>'], ty: [':W'], to: 'c', from: ':W:1' } },
      { input: { id: '5', op: 'total', from: 'c' } },
      { output: { id: '5', re: [2], ty: ['Integer'], to: 'c' } },
      { input: { id: '6', op: [[3], 'used!'], ty: [['Integer']], to: ':W:1', from: 'c' } },
      { output: { id: '6', re: ['#<:W:1>'], ty: [':W'], to: 'c', from: ':W:1' } },
      { input: { id: '7', op: 'total', from: 'c' } },
      { output: { id: '7', re: [3], ty: ['Integer'], to: 'c' } },
      { input: { id: '8', op: [[4], 'tail!'], ty: [['Integer']], to: ':W:1', from: 'c' } },
      { output: { id: '8', re: [5], ty: ['Integer'], to: 'c', from: ':W:1' } },
      { input: { id: '9', op: [[5], 'last!'], ty: [['Integer']], to: ':W:1', from: 'c' } },
      { output: { id: '9', re: [10], ty: ['Integer'], to: 'c', from: ':W:1' } },
    );
  });
});

describe('a write in parens is a value', () => {
  it('on a line of its own, not a body\'s last, nothing uses it', () => {
    expect(() => compileSource(`
      c *Integer = 0
      @f! = (n Integer) -> {
        (c <- n)
        c <- 1
      }
    `)).toThrow("'(c <- …)' is a value, and nothing uses it: write 'c <- …' to send the write, or 'c <-- …' to wait for it");
  });

  it('as the last line of a writer that returns self, it is discarded', () => {
    expect(() => compileSource(`
      c *Integer = 0
      @f! = (n Integer) -> {
        m Integer = n
        (c <- m)
      }
    `)).toThrow("'@f!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it");
  });

  it('a silent call\'s value can\'t be written', () => {
    expect(() => compileSource(`
      c *Integer = 0
      n = () -> 1
      @f! = { c <- n()... }
    `)).toThrow();
  });
});
