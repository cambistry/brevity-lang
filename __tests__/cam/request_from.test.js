import { createActor } from '../helpers.js';

// A request's `fr` is the scope that sends it (notes/from-names-the-sending-scope-2026-11-29.md):
// a function (`:g`, `:~h`, `:#p`), a lambda in it, numbered in source order (`:g:@0`), a local
// named function (`:g:f`), a block of an `if` (a lambda too), a singleton's function
// (`:~q:ask`). The actor's own code leaves it out. Intrinsics carry it as calls do.

const script = `
  use Svc = "svc" as { val *Integer; one () -> (Integer) }

  @g = {
    n Integer = Svc.one()
    return n
  }
  @viaH = () -> h()
  h = {
    n Integer = Svc.one()
    return n
  }
  @viaP = () -> #p()
  #p = {
    n Integer = Svc.one()
    return n
  }
  @local = {
    f = (k Integer) -> {
      n Integer = Svc.one()
      return n + k
    }
    m Integer = f(1)
    return m
  }
  @over = {
    nums List[Integer] = [1]
    xs List[Integer] = over(nums) (item Integer) -> {
      n Integer = Svc.one()
      n + item
    }
    return xs
  }
  @branch = (c Boolean) -> {
    a Integer = Svc.one()
    if c {
      b Integer = Svc.one()
      return a + b
    }
    return a
  }
  q = actor {
    @ask = {
      n Integer = Svc.one()
      return n
    }
  }
  @viaQ = {
    n Integer = q.ask()
    return n
  }
  @watch. = { sub Svc.val, (v) -> { } }
  @put. = { Svc.val <- 3 }
`;

describe('a request is sent from its scope', () => {
  it('a function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'g', fr: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', fr: ':g' } },
        { input: { id: '1', re: 4, ty: 'Integer', to: ':g' } },
        { output: { id: 'a', re: 4, ty: 'Integer', to: 'c' } },
      ],
    });
  });

  it('a protected function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'viaH', fr: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', fr: ':~h' } },
      ],
    });
  });

  it('a private function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'viaP', fr: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', fr: ':#p' } },
      ],
    });
  });

  it('a local named function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'local', fr: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', fr: ':local:f' } },
        { input: { id: '1', re: 4, ty: 'Integer', to: ':local:f' } },
        { output: { id: 'a', re: 5, ty: 'Integer', to: 'c' } },
      ],
    });
  });

  it('an over body', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'over', fr: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', fr: ':over:@0' } },
      ],
    });
  });

  it('a block of an if, after its function\'s own call', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: [[true], 'branch'], ty: 'Boolean', fr: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', fr: ':branch' } },
        { input: { id: '1', re: 1, ty: 'Integer', to: ':branch' } },
        { output: { id: '2', op: 'one', to: 'svc', fr: ':branch:@0' } },
        { input: { id: '2', re: 2, ty: 'Integer', to: ':branch:@0' } },
        { output: { id: 'a', re: 3, ty: 'Integer', to: 'c' } },
      ],
    });
  });

  it('a singleton\'s function', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'viaQ', fr: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', fr: ':~q:ask' } },
        { input: { id: '1', re: 6, ty: 'Integer', to: ':~q:ask' } },
        { output: { id: 'a', re: 6, ty: 'Integer', to: 'c' } },
      ],
    });
  });

  it('a $sub', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'watch.', fr: 'c' } },
        { output: { id: '1', op: '$sub', to: 'svc:val', fr: ':watch.' } },
      ],
    });
  });

  it('a $set', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'put.', fr: 'c' } },
        { output: { op: [[3], '$set.'], to: 'svc:val', ty: 'Integer', fr: ':put.' } },
      ],
    });
  });
});
