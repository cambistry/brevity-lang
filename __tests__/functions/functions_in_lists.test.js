import { expectBehavior } from '../helpers.js';

// A function value in a List goes out as its address, tagged with its own signature, beside
// values of other types each tagged as itself (notes/wire-list-tags-2026-12-10.md: no `ty` holds
// `%or`).
describe('functions in a List', () => {
  const script = `
    f = (x Integer) -> x * 2
    @mixed = (n Integer) -> {
      xs List[(Integer) -> (Integer) | Integer] = [&f, n]
      return xs
    }
    @lambda = (n Integer) -> {
      xs List[(Integer) -> (Integer) | Integer] = [(x Integer) -> x * 2, n]
      return xs
    }
    @two = () -> {
      xs = [&f, &f]
      return xs
    }
  `;
  const fTag = ['%f', { args: ['Integer'], re: ['Integer'], writes: false }];

  it('a function beside an Integer: each tagged as itself', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mixed: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['#<:~f>', 3], ty: ['%t', 'List', [fTag, 'Integer']], to: 'c' } },
      { input: { id: '2', op: { lambda: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: ['#<:lambda:@0>', 3], ty: ['%t', 'List', [fTag, 'Integer']], to: 'c' } },
    );
  });

  it('functions alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'two', fr: 'c' } },
      { output: { id: '1', re: ['#<:~f>', '#<:~f>'], ty: ['%t', 'List', [fTag, fTag]], to: 'c' } },
    );
  });
});
