import { expectBehavior, createActor } from '../helpers.js';

// A lambda as a value is its address, relative to its actor, tagged with its
// signature; one in a `*Function` cell is tagged `Function`. Its address is under the
// scope it's written in: `:lam:g` for a local named function of `lam`'s, `:@0` for a
// lambda at the actor's level. A call through the value reaches the lambda, and so
// does a request to its address (notes/from-names-the-sending-scope-2026-11-29.md).

describe('a lambda as a value', () => {
  const script = `
    transform *Function = (x Integer) -> x * 3
    @lam = { g = (k Integer) -> k + 1; return &g }
    @apply = (n Integer) -> { r Integer = transform(n); return r }
    @local = (n Integer) -> { g = (k Integer) -> k + 1; r Integer = g(n); return r }

    @one = () -> { { 1 } }
    @noop = () -->
      { }
    end @noop
  `;

  it('a lambda in a *Function cell is its address, tagged Function', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~transform' }, from: 't' } },
      { output: { id: '1', re: ['#<:@0>'], ty: ['Function'], to: 't' } },
    );
  });

  it('a local lambda replied is its address, tagged with its signature', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'lam', from: 't' } },
      { output: { id: '2', re: ['#<:lam:g>'], ty: [['%f', { args: ['Integer'], re: ['Integer'], writes: false }]], to: 't' } },
    );
  });

  it('a request to a lambda\'s address reaches it', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [[4], 'g'], ty: [['Integer']], to: ':lam:g', from: 't' } },
      { output: { id: '5', re: [5], ty: ['Integer'], to: 't', from: ':lam:g' } },
    );
  });

  it("a call through a cell's lambda reaches it", async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[2], 'apply'], ty: [['Integer']], from: 't' } },
      { output: { id: '3', ty: ['Integer'], re: [6], to: 't' } },
    );
  });

  it('a call through a local lambda reaches it', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[2], 'local'], ty: [['Integer']], from: 't' } },
      { output: { id: '4', ty: ['Integer'], re: [3], to: 't' } },
    );
  });

  // A function written as a reply, a braced body's or a lineal body's tail (`{ 1 }`, `{ }`), is a
  // lambda as a value too: its address, tagged with its signature, and a function of that
  // signature in the document.
  describe('a function written as a reply', () => {
    it('is its address, tagged with its signature', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'one', from: 't' } },
        { output: { id: '1', re: ['#<:one:@0>'], ty: [['%f', { re: ['Integer'], writes: false }]], to: 't' } },
        { input: { id: '2', op: 'noop', from: 't' } },
        { output: { id: '2', re: ['#<:noop:@0>'], ty: [['%f', { re: [], writes: false }]], to: 't' } },
      );
    });

    it('a request to its address reaches it', async () => {
      await expectBehavior(script,
        { input: { id: '3', op: 'one', from: 't' } },
        { output: { id: '3', re: ['#<:one:@0>'], ty: [['%f', { re: ['Integer'], writes: false }]], to: 't' } },
        { input: { id: '4', op: '@0', to: ':one:@0', from: 't' } },
        { output: { id: '4', re: [1], ty: ['Integer'], to: 't', from: ':one:@0' } },
      );
    });
  });
});

// A lambda calls an imported function as the function around it does: a request to
// the service, sent from the lambda's own address.
describe('a lambda calling an imported function', () => {
  const remotes = [{ path: 'S', service: { public: { ping: [{ args: ['Integer'], re: ['Integer'], writes: false }] } } }];
  const script = `
    use S::ping
    @g = {
      f = (n Integer) -> { r Integer = ping(n); return r }
      x Integer = f(1)
      return x
    }
  `;

  it('sends the request and replies its answer', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'g', from: 'c' } },
        { output: { id: '1', op: [[1], 'ping'], ty: [['Integer']], to: 'S', from: ':g:f' } },
        { input: { id: '1', re: [5], ty: ['Integer'], to: ':g:f', from: 'S' } },
        { output: { id: 'a', re: [5], ty: ['Integer'], to: 'c' } },
      ],
    });
  });
});
