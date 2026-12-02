import { expectBehavior, compileSource } from '../helpers.js';

// A second paren group after a function's params binds fields of its request: `(:from)`
// or `(from: name)`. `from` is Text, the address as it arrived; for a direct local call,
// with no message sent, the calling scope's address. It isn't part of the signature: the
// caller never passes it. notes/receiving-from-2026-11-30.md.

describe('a function reads its request\'s from', () => {
  const script = `
    who = ()(:from) -> { return from }
    @ask = (kind Text)(:from) -> { return kind + " from " + from }
    @named = ()(from: f) -> f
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
    Box = *{
      @tell = { x Text = who2(); return x }
      who2 = ()(:from) -> { return from }
      @asked = ()(:from) -> { return from }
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
      { input: { id: '1', op: [['make'], 'ask'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['make from c'], ty: ['Text'], to: 'c' } },
    );
  });

  it('under another name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', from: 'Scene:node' } },
      { output: { id: '1', re: ['Scene:node'], ty: ['Text'], to: 'Scene:node' } },
    );
  });

  it('a direct local call: the calling function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', from: 'c' } },
      { output: { id: '1', re: [':local'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a direct local call from a lambda: the lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambda', from: 'c' } },
      { output: { id: '1', re: [':inLambda:g'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a typed bind of a direct local call in a lambda: the lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambdaTyped', from: 'c' } },
      { output: { id: '1', re: [':inLambdaTyped:g'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a call from the actor to its instance: the calling function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'askInstance', from: 'c' } },
      { output: { id: '1', re: [':askInstance'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a direct local call in an instance: its function, under the instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inInstance', from: 'c' } },
      { output: { id: '1', re: [':~Box:1:tell'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('a constructor reads its $new\'s from', () => {
  const script = `
    @Box = *(value Integer)(:from) -> {
      maker Text = from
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
      { input: { id: '1', op: 'build', from: 'c' } },
      { output: { id: '1', re: [':build'], ty: ['Text'], to: 'c' } },
    );
  });

  it('built by a $new: as the request arrived', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], '$new'], ty: [['Integer']], to: ':Box', from: 'c' } },
      { output: { id: '1', re: ['#<:Box:1>'], ty: [':Box'], to: 'c', from: ':Box' } },
      { input: { id: '2', op: 'maker', to: ':Box:1', from: 'c' } },
      { output: { id: '2', re: ['c'], ty: ['Text'], to: 'c', from: ':Box:1' } },
    );
  });
});

describe('a function reads its request\'s from — compile errors', () => {
  it('a field other than from', () => {
    expect(() => compileSource('@f = (k Text)(:to) -> { return k }\n')).toThrow("'to' in the group after a function's params: it binds fields of the function's request, and the one it reads is 'from': write '(:from)' or '(from: name)'");
  });

  it('a bare name', () => {
    expect(() => compileSource('@f = (k Text)(msg) -> { return k }\n')).toThrow("The group after a function's params binds fields of the function's request, and the one it reads is 'from': write '(:from)' or '(from: name)'");
  });

  it('a param and the request field under one name', () => {
    expect(() => compileSource('@f = (from Text)(:from) -> { return from }\n')).toThrow("'from' is a param and the request's 'from': name one of them differently");
  });

  it('it is not an arg: a call passes the params only', () => {
    expect(() => compileSource('who = (a Text)(:from) -> { return from }\n@g = { x Text = who("a", "c"); return x }\n')).toThrow("'who()' call doesn't match any function signature: <Text>. Got 2 positional.");
  });
});
