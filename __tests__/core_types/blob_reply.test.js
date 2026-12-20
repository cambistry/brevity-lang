import { expectBehavior, compileSource } from '../helpers.js';

// A function's reply `v as Blob` is a Blob wherever the call is read: an actor's function, a local
// one, and an expression body alike.

describe('A reply `as Blob` is a Blob where it is called', () => {
  const script = `
    @Box = () -> *{
      @bytes = { return "ab" as Blob }
      @short = () -> "abc" as Blob
      @named = { return (data: "abcde" as Blob, n: 1) }
    }
    pair = { return "abcd" as Blob }
    @six = { return "abcdef" as Blob }

    @onActor = {
      b = @Box()
      x Blob = b.bytes()
      return Blob.size(x)
    }
    @onTail = {
      b = @Box()
      return Blob.size(b.short())
    }
    @local = { return Blob.size(pair()) }
    @whole = {
      b = @Box()
      return b.bytes()
    }
    @untyped = {
      b = @Box()
      x = b.bytes()
      return Blob.size(x)
    }
    @field = {
      b = @Box()
      (data:, n:) = b.named()
      return Blob.size(data) + n
    }
    @handler = { return Blob.size(@six()) }
  `;

  it("an actor's function", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'onActor', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 2, to: 'c' } },
    );
  });

  it('an expression body', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'onTail', fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 3, to: 'c' } },
    );
  });

  it('a local function', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'local', fr: 'c' } },
      { output: { id: '3', ty: 'Integer', re: 4, to: 'c' } },
    );
  });

  it('the call as the reply', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'whole', fr: 'c' } },
      { output: { id: '4', ty: 'Blob', re: 'YWI=', to: 'c' } },
    );
  });

  it('an untyped bind of the reply', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'untyped', fr: 'c' } },
      { output: { id: '5', ty: 'Integer', re: 2, to: 'c' } },
    );
  });

  it('a named field of the reply', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'field', fr: 'c' } },
      { output: { id: '6', ty: 'Integer', re: 6, to: 'c' } },
    );
  });

  it("a file-level handler's reply", async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'handler', fr: 'c' } },
      { output: { id: '7', ty: 'Integer', re: 6, to: 'c' } },
    );
  });
});

describe('A reply `as Blob` is refused where a Blob is', () => {
  it("an actor's function's reply joined with '+'", () => {
    expect(() => compileSource(`
      @Box = () -> *{ @bytes = { return "ab" as Blob } }
      @blob = {
        b = @Box()
        x Blob = b.bytes() + b.bytes()
        return x
      }
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got a Blob and a Blob");
  });

  it("a named field's value joined with Text", () => {
    expect(() => compileSource(`
      @Box = () -> *{ @named = { return (data: "ab" as Blob, n: 1) } }
      @p = {
        b = @Box()
        (data:, n:) = b.named()
        return data + "x"
      }
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got a Blob and a Text");
  });

  it("a local function's reply given for Text", () => {
    expect(() => compileSource(`
      f = { return "ab" as Blob }
      @text = {
        t Text = f()
        return t
      }
    `)).toThrow(/Blob/);
  });
});
