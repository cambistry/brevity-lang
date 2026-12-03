import { createActor } from '../helpers.js';

// A reply goes to the scope that sent its request (notes/from-names-the-sending-scope-2026-11-29.md):
// its `to` names a function, a private one, a lambda or an instance's function, and the code
// waiting on it there takes it, by its id.

describe('a reply addressed to a scope of the file actor', () => {
  const script = `
    use Svc = "svc.bv" as { one () -> (Integer) }
    @g = {
      n Integer = Svc.one()
      return n + 1
    }
    @p = () -> #h()
    #h = {
      n Integer = Svc.one()
      return n * 10
    }
    @l = {
      nums List[Integer] = [1]
      xs List[Integer] = over(nums) (item Integer) -> {
        n Integer = Svc.one()
        n + item
      }
      return xs
    }
  `;

  it('a function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'g', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc.bv', from: ':g' } },
        { input: { id: '1', re: [4], ty: ['Integer'], to: ':g' } },
        { output: { id: 'a', re: [5], ty: ['Integer'], to: 'c' } },
      ],
    });
  });

  it('a private function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'p', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc.bv', from: ':#h' } },
        { input: { id: '1', re: [4], ty: ['Integer'], to: ':#h' } },
        { output: { id: 'a', re: [40], ty: ['Integer'], to: 'c' } },
      ],
    });
  });

  it('a lambda', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'l', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc.bv', from: ':l:@0' } },
        { input: { id: '1', re: [4], ty: ['Integer'], to: ':l:@0' } },
        { output: { id: 'a', re: [[5]], ty: [['%t', 'List', ['Integer']]], to: 'c' } },
      ],
    });
  });
});

describe('a reply addressed to a function of an instance', () => {
  const script = `
    use Svc = "svc.bv" as { one () -> (Integer) }
    @Box = *{
      @get = {
        n Integer = Svc.one()
        return n + 1
      }
    }
  `;

  it('reaches the instance\'s function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: '$new', to: ':Box', from: 'c' } },
        { output: { id: 'a', re: ['#<:Box:1>'], ty: [':Box'], to: 'c', from: ':Box' } },
        { input: { id: 'b', op: 'get', to: ':Box:1', from: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'one' }) },
        { input: { id: '1', re: [4], ty: ['Integer'], to: ':Box:1:get' } },
        { output: { id: 'b', re: [5], ty: ['Integer'], to: 'c', from: ':Box:1' } },
      ],
    });
  });
});
