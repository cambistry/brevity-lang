import { expectBehavior } from '../helpers.js';

// A body's local function replied by reference (`return &g`) is its address, answered by its arm:
// one that writes a cell of the body (`g!`) too, the cell kept where its arm reads it
// (src/captures.js, `by: 'cell'`). Called in the body, it writes the body's cell.
describe("a body's local function replied by reference", () => {
  const script = `
    @local = (k Integer) -> {
      g = (x Integer) -> x + k
      return &g
    }
    @localW! = {
      m *Integer = 0
      g! = () -> { m <- 1 }
      return &g!
    }
    @inBody = {
      m *Integer = 0
      g! = () -> { m <- m + 2 }
      g!()
      g!()
      return m
    }
  `;

  it('is its address, its reply saying it reads', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { local: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:local:g:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
    );
  });

  it('that writes, is its address, answered there', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'localW!', fr: 'c' } },
      { output: { id: '1', re: '#<:localW!:g!>', ty: ['%f', { re: ['Actor'], writes: true }], to: 'c' } },
      { input: { id: '2', op: 'g!', to: ':localW!:g!', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c', fr: ':localW!:g!' } },
    );
  });

  it('that writes, called in its body, writes the body\'s cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inBody', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });
});
