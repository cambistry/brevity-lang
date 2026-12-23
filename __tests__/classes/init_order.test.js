import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A constructor block runs in text order. An actor can't read or write one of its own
// cells above the line that declares it, directly or through anything that runs there:
// a call to its own function, a class it constructs, a function handed to `over`.
// A function that only refers to a later cell, and isn't called yet, is fine.
// See notes/forward-reads-in-constructor-blocks-2026-11-11.md.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a read before its declaration — validation', () => {
  it('a function passed to another actor, reading a name bound above the line, is fine', () => {
    expect(() => compileSource(`
      use S = "./s" as { f (() -> (Integer)) -> (Integer) }
      r Integer = 5
      fn = () -> r
      x Integer = S.f(&fn)
      @x = () -> x
    `)).not.toThrow();
  });

  it('a function that refers to a later cell, not called during construction, is fine', () => {
    expect(() => compileSource('f = (n Integer) -> n + b\nb Integer = 2\n@v = { return f(1) }\n')).not.toThrow();
  });

  it("a class's functions that read a later cell are fine", () => {
    expect(() => compileSource('W = () -> *{\n  @s = () -> total\n}\nkid = W()\ntotal *Integer = 4\n@v = () -> 1\n')).not.toThrow();
  });
});

// A body runs in text order too: a cell of its own is read or written only below its line.
describe("a read before its declaration in a body — validation", () => {
  it('a local function that refers to a later cell, called below it, is fine', () => {
    expect(() => compileSource(`
@body = {
  f = () -> c
  c *Integer = 5
  return x: f()
}
`)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// A class whose construction reads cells of the actor around it declared below the
// line that makes it isn't waited for. Its reads are messages to that actor, so they
// wait for those cells' lines; the block goes on, and its end waits for the class.
// What's sent to the child waits behind its construction, so using it above those
// lines is an error.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a class constructed before a cell its construction reads', () => {
  const script = `
    Outer = () -> *{
      Inner = () -> *{
        seen Integer = late + 1
      }
      i = Inner()
      late *Integer = 7
      after Integer = late * 10
    }
    W = () -> *{
      s Integer = total * 2
    }
    kid = W()
    total *Integer = 4
    o = Outer()
  `;

  it("reads the cell's value from its line", async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~seen', target: '~o ~i' }, fr: 't' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 't' } },
    );
  });

  it('the block goes on past it', async () => {
    await expectBehavior(script,
      { input: { id: '2', test: { get: '~after', target: '~o' }, fr: 't' } },
      { output: { id: '2', re: 70, ty: 'Integer', to: 't' } },
    );
  });

  it("a class of the file reading the file actor's cell", async () => {
    await expectBehavior(script,
      { input: { id: '3', test: { get: '~s', target: '~kid' }, fr: 't' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 't' } },
    );
  });
});

describe('a class two levels down reading a later cell', () => {
  const script = `
    Outer = () -> *{
      Inner = () -> *{
        Deep = () -> *{
          d Integer = late
        }
        dd = Deep()
      }
      i = Inner()
      late *Integer = 7
    }
    o = Outer()
  `;

  it('waits for the cell two actors up', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~d', target: '~o ~i ~dd' }, fr: 't' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 't' } },
    );
  });
});

describe('a read below its declaration', () => {
  const script = `
    a *Integer = 1
    b Integer = a + 1
    f = (n Integer) -> n + late
    late *Integer = 10
    c Integer = f(b)
    @b = () -> b
    @c = () -> c
    @f = { return f(0) }
  `;

  it('reads the declared value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'b', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 2, to: 'c' } },
    );
  });

  it('a call below every cell it reads', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'c', fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 12, to: 'c' } },
    );
  });

  it('a function declared above the cell it reads, called after construction', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'f', fr: 'c' } },
      { output: { id: '3', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});
