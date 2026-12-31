import { expectBehavior } from '../helpers.js';

// A subscription to a local function's value is replayed when a cell it reads is written, as a
// file lambda's is (closure_subscribe_interop.test.js), with the captures of the construction it
// names: `mk(1)`'s closure is `1 + c`, `mk(2)`'s `2 + c`.

describe('a subscription to a local closure', () => {
  const script = `
    c *Integer = 100
    @mk = (n Integer) -> {
      g = () -> n + c
      return &g
    }
    @bump. = (v Integer) -> { c <- v }
  `;

  it('is replayed when a cell it reads is written, with its own captures', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mk: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:mk:g:1>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: { mk: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: '#<:mk:g:2>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: 's1', op: '$sub', to: ':mk:g:1', fr: 'c' } },
      { output: { id: 's1', re: 101, ty: 'Integer', to: 'c', fr: ':mk:g:1' } },
      { input: { id: 's2', op: '$sub', to: ':mk:g:2', fr: 'c' } },
      { output: { id: 's2', re: 102, ty: 'Integer', to: 'c', fr: ':mk:g:2' } },
      { input: { id: '3', op: { 'bump.': 200 }, ty: 'Integer', fr: 'c' } },
      { output: { id: 's1', re: 201, ty: 'Integer', to: 'c', fr: ':mk:g:1' } },
      { output: { id: 's2', re: 202, ty: 'Integer', to: 'c', fr: ':mk:g:2' } },
    );
  });
});
