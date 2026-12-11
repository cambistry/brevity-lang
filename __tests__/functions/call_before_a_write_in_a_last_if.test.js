import { createActor } from '../helpers.js';

// A call to another actor in the `if` that ends a body, with a statement after it, is sent:
// the branch runs it for its effect (kanban/bv/model/board.bv's `arrange!`, whose
// `Tickets.fill!` was left out on erlang, so the board's tickets had no cards).

const script = `
  use Svc = "svc"
  n *Integer = 0
  @arrange! = {
    if n == 0 {
      Svc.fill!(3)
      n <- 1
    }
  }
  touched *Integer = 0
  touch! = { touched <- touched + 1 }
  @bump! = {
    if touched == 0 {
      touch!
      n <- 5
    }
  }
  @count = () -> n
  @touches = () -> touched
`;
const remotes = [{ path: 'svc', service: { public: { 'fill!': [{ args: ['Integer'], re: ['Integer'], writes: true }] } } }];

describe('a call to another actor before a write, in a body\'s last if', () => {
  it('is sent, and the write follows', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'arrange!', from: 'c' } },
        { output: { id: '1', op: [3, 'fill!'], ty: ['Integer'], to: 'svc', from: ':arrange!:@0' } },
        { input: { id: '1', re: 0, ty: 'Integer' } },
        { output: { id: 'a', re: '#<:>', ty: '*', to: 'c' } },
        { input: { id: 'b', op: 'count', from: 'c' } },
        { output: { id: 'b', re: 1, ty: 'Integer', to: 'c' } },
      ],
    });
  });

  it('a call to its own function, likewise', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'bump!', from: 'c' } },
        { output: { id: 'a', re: '#<:>', ty: '*', to: 'c' } },
        { input: { id: 'b', op: 'touches', from: 'c' } },
        { output: { id: 'b', re: 1, ty: 'Integer', to: 'c' } },
        { input: { id: 'c', op: 'count', from: 'c' } },
        { output: { id: 'c', re: 5, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});
