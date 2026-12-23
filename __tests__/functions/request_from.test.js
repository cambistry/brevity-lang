import { expectBehavior } from '../helpers.js';

// A second paren group after a function's params binds fields of its request: `(:fr)`
// or `(fr: name)`. `fr` is Text, the address as it arrived; for a direct local call,
// with no message sent, the calling scope's address. It isn't part of the signature: the
// caller never passes it. notes/receiving-from-2026-11-30.md.

describe('a function reads its request\'s fr', () => {
  const script = `
    who = ()(:fr) -> { return fr }
    @ask = (kind Text)(:fr) -> { return kind + " from " + fr }
    @named = ()(fr: f) -> f
    @local = {
      x Text = who()
      return x
    }
    @inLambda = {
      g = () -> who()
      z Text = g()
      return z
    }
    @inLambdaTyped = {
      g = { y Text = who(); return y }
      z Text = g()
      return z
    }
    Box = () -> *{
      @tell = { x Text = who2(); return x }
      who2 = ()(:fr) -> { return fr }
      @asked = ()(:fr) -> { return fr }
    }
    @askInstance = {
      b = Box()
      x Text = b.asked()
      return x
    }
    @inInstance = {
      b = Box()
      x Text = b.tell()
      return x
    }
  `;

  it('as the request arrived', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ask: 'make' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 'make from c', ty: 'Text', to: 'c' } },
    );
  });

  it('under another name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', fr: 'Scene:node' } },
      { output: { id: '1', re: 'Scene:node', ty: 'Text', to: 'Scene:node' } },
    );
  });

  it('a direct local call: the calling function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', fr: 'c' } },
      { output: { id: '1', re: ':local', ty: 'Text', to: 'c' } },
    );
  });

  it('a direct local call from a lambda: the lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambda', fr: 'c' } },
      { output: { id: '1', re: ':inLambda:g', ty: 'Text', to: 'c' } },
    );
  });

  it('a typed bind of a direct local call in a lambda: the lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambdaTyped', fr: 'c' } },
      { output: { id: '1', re: ':inLambdaTyped:g', ty: 'Text', to: 'c' } },
    );
  });

  it('a call from the actor to its instance: the calling function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'askInstance', fr: 'c' } },
      { output: { id: '1', re: ':askInstance', ty: 'Text', to: 'c' } },
    );
  });

  it('a direct local call in an instance: its function, under the instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inInstance', fr: 'c' } },
      { output: { id: '1', re: ':~Box:1:tell', ty: 'Text', to: 'c' } },
    );
  });
});

describe('a constructor reads its $new\'s fr', () => {
  const script = `
    @Box = (value Integer)(:fr) -> *{
      maker Text = fr
      @maker = { return maker }
    }
    @build = {
      b = @Box(1)
      x Text = b.maker()
      return x
    }
  `;

  it('built here: the calling function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'build', fr: 'c' } },
      { output: { id: '1', re: ':build', ty: 'Text', to: 'c' } },
    );
  });

  it('built by a $new: as the request arrived', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c', fr: ':Box' } },
      { input: { id: '2', op: 'maker', to: ':Box:1', fr: 'c' } },
      { output: { id: '2', re: 'c', ty: 'Text', to: 'c', fr: ':Box:1' } },
    );
  });
});

