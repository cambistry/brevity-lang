import { createActor } from '../helpers.js';

// A class's requests come from its construction or its instance
// (notes/from-names-the-sending-scope-2026-11-29.md): an instance's ID is made when it's
// made, so its construction sends from `:Class:ID`; a subclass's, `super()` and the
// parent's body included, from `:Sub:ID`; an instance's function from `:Class:ID:fn`.
// Scopes inside an instance nest by the same rules. Each goes out under the instance's
// own ids, and its reply comes back to that address.

const script = `
  use Svc = "svc" as { one () -> (Integer) }

  @Box = *{
    n Integer = Svc.one()
    @get = {
      m Integer = Svc.one()
      return n + m
    }
  }
  @Big = @Box ^ *{
    super()
    k Integer = Svc.one()
    @more = {
      j Integer = Svc.one()
      return k + j
    }
  }
  Outer = *{
    q = actor {
      @ask = {
        n Integer = Svc.one()
        return n
      }
    }
    Inner = *{
      @ask = {
        n Integer = Svc.one()
        return n
      }
    }
    @viaQ = {
      n Integer = q.ask()
      return n
    }
    @viaInner = {
      i = Inner()
      n Integer = i.ask()
      return n
    }
  }

  @call = {
    b = @Box()
    k Integer = b.get()
    return k
  }
  @sub = {
    b = @Big()
    k Integer = b.more()
    return k
  }
  @nestedActor = {
    o = Outer()
    n Integer = o.viaQ()
    return n
  }
  @nestedClass = {
    o = Outer()
    n Integer = o.viaInner()
    return n
  }
`;

describe('a class\'s request is sent from its construction or its instance', () => {
  it('its construction, then its function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'call', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':Box:1' } },
        { input: { id: '1', re: [4], ty: ['Integer'], to: ':Box:1' } },
        { output: { id: '2', op: 'one', to: 'svc', from: ':Box:1:get' } },
        { input: { id: '2', re: [5], ty: ['Integer'], to: ':Box:1:get' } },
        { output: { id: 'a', re: [9], ty: ['Integer'], to: 'c' } },
      ],
    });
  });

  it('a subclass\'s construction, its parent\'s body included', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'sub', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':Big:1' } },
        { input: { id: '1', re: [1], ty: ['Integer'], to: ':Big:1' } },
        { output: { id: '2', op: 'one', to: 'svc', from: ':Big:1' } },
        { input: { id: '2', re: [2], ty: ['Integer'], to: ':Big:1' } },
        { output: { id: '3', op: 'one', to: 'svc', from: ':Big:1:more' } },
        { input: { id: '3', re: [3], ty: ['Integer'], to: ':Big:1:more' } },
        { output: { id: 'a', re: [5], ty: ['Integer'], to: 'c' } },
      ],
    });
  });

  it('a construction by $new', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: '$new', to: ':Box', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':Box:1' } },
        { input: { id: '1', re: [4], ty: ['Integer'], to: ':Box:1' } },
        { output: { id: 'a', re: ['#<:Box:1>'], ty: [':Box'], to: 'c', from: ':Box' } },
      ],
    });
  });

  it('an actor in an instance', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'nestedActor', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':~Outer:1:~q:ask' } },
        { input: { id: '1', re: [6], ty: ['Integer'], to: ':~Outer:1:~q:ask' } },
        { output: { id: 'a', re: [6], ty: ['Integer'], to: 'c' } },
      ],
    });
  });

  it('an instance in an instance', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'nestedClass', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':~Outer:1:~Inner:1:ask' } },
        { input: { id: '1', re: [7], ty: ['Integer'], to: ':~Outer:1:~Inner:1:ask' } },
        { output: { id: 'a', re: [7], ty: ['Integer'], to: 'c' } },
      ],
    });
  });
});
