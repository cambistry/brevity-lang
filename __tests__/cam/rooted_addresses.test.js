import { expectBehavior } from '../helpers.js';

// An address that leads with a colon is a path from the file's root: the file's actors share its
// namespace (notes/addresses-are-rooted-at-the-file-2026-12-19.md). A request's `fr` names the
// function it came from by that path, and a function value an inner actor or an instance hands
// out is written by it, wherever in the file it's held, and reaches that actor's function.

describe('an in-file request is from its root path', () => {
  const script = `
    A = actor { @go = ()(:fr) -> { return fr } }
    B = actor {
      @fn = ()(:fr) -> { return fr }
      @viaA = () : Text -> A.go()
    }
    Box = *() -->
      @me = { return self }
    end Box
    b = Box()
    atBody Text = B.fn()

    @outerToB = () : Text -> B.fn()
    @bToA = () : Text -> B.viaA()
    @bodyFr = { atBody }
    @boxMe = { b.me() }
    @box = { return b }
  `;

  it("a handler's call", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'outerToB', fr: 'c' } }, { output: { id: '1', re: ':outerToB', ty: 'Text', to: 'c' } });
  });

  it("an inner actor's call", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'bToA', fr: 'c' } }, { output: { id: '1', re: ':~B:viaA', ty: 'Text', to: 'c' } });
  });

  it("the file's body's call", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'bodyFr', fr: 'c' } }, { output: { id: '1', re: ':', ty: 'Text', to: 'c' } });
  });

  it('an instance replying itself is held at its root path', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'boxMe', fr: 'c' } }, { output: { id: '1', re: '#<:~Box:1>', ty: ':~Box', to: 'c' } });
  });

  it('an instance as a value', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'box', fr: 'c' } }, { output: { id: '1', re: '#<:~Box:1>', ty: ':~Box', to: 'c' } });
  });
});

describe("an inner actor's or an instance's function value, handed out", () => {
  const script = `
    A = actor {
      h = { 5 }
      @give = { return &h }
      @giveLam = () : ((n Integer) -> (Integer)) -> { return (n Integer) -> n + 1 }
    }
    K = actor {
      @run = (k () -> (Integer)) -> { k() }
      @show = (k () -> (Integer)) -> { return k }
    }
    Box = *() -->
      f = { 8 }
      @hand = { return &f }
      @handLam = () : ((n Integer) -> (Integer)) -> { return (n Integer) -> n + 2 }
    end Box
    b = Box()
    own = { 6 }

    @aH = { A.give() }
    @ownH = { return &own }
    @boxF = { b.hand() }
    @aLam = { A.giveLam() }
    @boxLam = { b.handLam() }
    @callA = () : Integer -> { k = A.give(); return k() }
    @callBox = () : Integer -> { k = b.hand(); return k() }
    @callALam = () : Integer -> { k = A.giveLam(); return k(1) }
    @callBoxLam = () : Integer -> { k = b.handLam(); return k(1) }
    @viaK = { K.run(A.give()) + K.run(b.hand()) }
    @heldByK = { K.show(b.hand()) }
  `;

  it("an inner actor's private function", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'aH', fr: 'c' } }, { output: { id: '1', re: '#<:~A:~h>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } });
  });

  it("the file's own private function", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'ownH', fr: 'c' } }, { output: { id: '1', re: '#<:~own>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } });
  });

  it("an instance's private function", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'boxF', fr: 'c' } }, { output: { id: '1', re: '#<:~Box:1:~f>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } });
  });

  it("an inner actor's lambda", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'aLam', fr: 'c' } }, { output: { id: '1', re: '#<:~A:giveLam:@0>', ty: ['%f', { args: [{ n: 'Integer' }], re: ['Integer'], writes: false }], to: 'c' } });
  });

  it("an instance's lambda", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'boxLam', fr: 'c' } }, { output: { id: '1', re: '#<:~Box:1:handLam:@0>', ty: ['%f', { args: [{ n: 'Integer' }], re: ['Integer'], writes: false }], to: 'c' } });
  });

  it("a call through an inner actor's private function reaches it", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'callA', fr: 'c' } }, { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } });
  });

  it("a call through an instance's private function reaches it", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'callBox', fr: 'c' } }, { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } });
  });

  it("a call through an inner actor's lambda reaches it", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'callALam', fr: 'c' } }, { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } });
  });

  it("a call through an instance's lambda reaches it", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'callBoxLam', fr: 'c' } }, { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } });
  });

  it('another inner actor given them calls each', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'viaK', fr: 'c' } }, { output: { id: '1', re: 13, ty: 'Integer', to: 'c' } });
  });

  it('a subscription reading one has it at its root path', async () => {
    await expectBehavior(script, { input: { id: '1', op: '$sub', to: ':boxF', fr: 'c' } }, { output: { id: '1', re: '#<:~Box:1:~f>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c', fr: ':boxF' } });
  });

  it('another inner actor holds one as it is spelled', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'heldByK', fr: 'c' } }, { output: { id: '1', re: '#<:~Box:1:~f>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } });
  });
});

describe("a function value of an actor nested in an inner actor, called", () => {
  const script = `
    Outer = actor {
      Inner = actor {
        g = { 9 }
        @give = { return &g }
      }
      Box = *() -->
        f = { 7 }
        @hand = { return &f }
      end Box
      b = Box()
      @give = { Inner.give() }
      @hand = { b.hand() }
    }
    @nested = { Outer.give() }
    @callNested = () : Integer -> {
      k = Outer.give()
      return k()
    }
    @boxIn = { Outer.hand() }
    @callBoxIn = () : Integer -> {
      k = Outer.hand()
      return k()
    }
  `;

  it("an inner actor's inner actor's: at its root path, and a call through it reaches it", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', fr: 'c' } },
      { output: { id: '1', re: '#<:~Outer:~Inner:~g>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'callNested', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it("an instance's in an inner actor: the same", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'boxIn', fr: 'c' } },
      { output: { id: '1', re: '#<:~Outer:~Box:1:~f>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'callBoxIn', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
});
