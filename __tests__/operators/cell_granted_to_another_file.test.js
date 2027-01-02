import { expectBehavior } from '../helpers.js';

// A cell of the file granted to another file's function goes as its address (`#<:~a>`), as an
// entry does, and the other file reads and writes it there (notes/granted-entries-2026-12-01.md).
// Only a granted cell is answered at its address from outside.
describe('a cell granted to another file', () => {
  const script = String.raw`
    use Svc = "./svc" as { inc! (*Integer) => () }
    a *Integer = 0
    b *Integer = 5
    @cell! = { Svc.inc!(*a) }
    @get = { return a }
  `;

  it('goes as its address, read and written there', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cell!', fr: 'c' } },
      { output: { id: '1', op: { 'inc!': '#<:~a>' }, ty: '*Integer', to: './svc', fr: ':cell!' } },
      { input: { id: 's1', op: '$get', to: ':~a', fr: './svc' } },
      { output: { id: 's1', re: 0, ty: 'Integer', to: './svc', fr: ':~a' } },
      { input: { id: 's2', op: { $set: 1 }, ty: 'Integer', to: ':~a', fr: './svc' } },
      { output: { id: 's2', re: '#<:~a>', ty: '*Integer', to: './svc', fr: ':~a' } },
      { input: { id: '1', re: [], fr: './svc' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'get', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a cell not granted is not answered from outside', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cell!', fr: 'c' } },
      { output: { id: '1', op: { 'inc!': '#<:~a>' }, ty: '*Integer', to: './svc', fr: ':cell!' } },
      { input: { id: 's1', op: '$get', to: ':~b', fr: './svc' } },
      { output: { id: 's1', ex: { $get: 'unhandled' }, to: './svc', fr: ':~b' } },
    );
  });
});
