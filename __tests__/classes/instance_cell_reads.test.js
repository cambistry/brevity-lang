import { expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// An instance's public cell, or its published constructor param, read by its name: its value,
// however the instance is reached (a name, a lambda's param, a constructor's param).
describe('an instance\'s public cell, read through a reference', () => {
  const script = `
    Box = (start Integer) -> *{
      @n *Integer = start
      @get = { @n }
      @pair = { return @n, 3 }
    }
    Peer = (@name: Text) -> *{
      @hi = { name }
    }
    Link = (peer Peer) -> *{
      @name = { peer.name }
      @shown = { "<#{peer.name}>" }
    }
    boxes List[Box] = [Box(1), Box(2)]
    p = Peer(name: "p")
    l = Link(p)
    built = Link(Peer(name: "q"))
    @viaCell = { List.map(boxes) (b Box) -> { b.n } }
    @viaGet = { List.map(boxes) (b Box) -> { b.get() } }
    @atCell = {
      b = List.at(boxes, 0) as Box
      return b.n
    }
    @viaParam = { l.name() }
    @viaParamShown = { l.shown() }
    @viaBuilt = { built.name() }
    Held = (b Box) -> *{
      @f = { return b.n }
      @g = { return b.get() }
      @fl = {
        g = () -> { return b.n }
        return g()
      }
      @gl = {
        g = () -> { return b.get() }
        return g()
      }
      @pl = {
        g = () -> { return ...b.pair() }
        return ...g()
      }
    }
    held = Held(Box(2))
    @viaCtorParam = { return held.f(), held.g() }
    @viaCtorLambda = { return held.fl() }
    @viaCtorLambdaGet = { return held.gl() }
    @viaCtorLambdaPair = { return ...held.pl() }
    @viaLambdaOne = { return holder.f() }
    Holder = () -> *{
      kb = Box(2)
      @f = {
        g = () -> { return kb.n }
        return g()
      }
      @h = {
        g = () -> { return kb.get() }
        return g()
      }
    }
    holder = Holder()
    @viaLambda = { return holder.f(), holder.h() }
  `;

  it('through a lambda\'s param, a getter, and bound from a List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCell', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'viaGet', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'atCell', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a published constructor param, through a constructor\'s param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaParam', fr: 'c' } },
      { output: { id: '1', re: 'p', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'viaParamShown', fr: 'c' } },
      { output: { id: '2', re: '<p>', ty: 'Text', to: 'c' } },
    );
  });

  it('a cell through a class\'s constructor param, and in a class\'s lambda local: read and called', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCtorParam', fr: 'c' } },
      { output: { id: '1', re: [2, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'viaLambda', fr: 'c' } },
      { output: { id: '2', re: [2, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a cell through a class's constructor param, in its lambda, replied as one value: read and called", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCtorLambda', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'viaCtorLambdaGet', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'viaLambdaOne', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it("a call replying several values, through a class's constructor param, in its lambda", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCtorLambdaPair', fr: 'c' } },
      { output: { id: '1', re: [2, 3], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a constructor\'s param built in its args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaBuilt', fr: 'c' } },
      { output: { id: '1', re: 'q', ty: 'Text', to: 'c' } },
    );
  });
});

// A function whose value is a call of another kind, on a service: its reply's one value, once.
describe('a function whose value is a call on a service', () => {
  const script = `
    use Svc = "./svc" as {
      name () -> (Text)
    }
    @hi = { Svc.name() }
  `;

  it('replies the call\'s value', async () => {
    const actor = await createActor(script);
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'hi', fr: 'c' } },
      { output: { id: '1', op: 'name', to: './svc', fr: ':hi' } },
      { input: { id: '1', re: 'svc', ty: 'Text', fr: './svc' } },
      { output: { id: 'a', re: 'svc', ty: 'Text', to: 'c' } },
    );
  });
});
