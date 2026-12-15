import { expectBehavior } from '../helpers.js';

// A reply flips its request's `fr` and `to`: its `to` is the request's `fr`, its `fr`
// the request's `to` (notes/from-names-the-sending-scope-2026-11-29.md). A request with no
// `to` gets a reply with no `fr`.

describe('a reply comes from where its request went', () => {
  const script = `
    @a *Integer = 1
    @put! = (v Integer) -> { @a <- v }
    @get = () -> @a
    @Box = *(n Integer) -> {
      @n *Integer = n
    }
  `;

  it('a call with no to: no from', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call to a function by address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', to: ':get', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c', fr: ':get' } },
    );
  });

  it('a subscription: its first value and each update', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':a', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c', fr: ':a' } },
      { input: { id: '2', op: [[5], 'put!'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c', fr: ':a' } },
    );
  });

  it('a new actor: from the class; its cell: from the cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], '$new'], ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c', fr: ':Box' } },
      { input: { id: '2', op: '$get', to: ':Box:1:n', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':Box:1:n' } },
    );
  });

  it('a failure too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ':Box:1:n', fr: 'c' } },
      { output: { id: '1', ex: { $get: 'unhandled' }, to: 'c', fr: ':Box:1:n' } },
    );
  });
});
