import { compileSource, expectBehavior } from '../helpers.js';

// Every name in value position is bound, or it's `'x' is not defined` (src/names.js).
// A local is bound from its line on; a cell, a function, a class and a `use`
// binding everywhere in their scope.

describe('a name is bound by', () => {
  it('a local, from its line on', () => expect(() => compileSource('@f = {\n  x = 2\n  y Integer = x + 1\n  return y\n}\n')).not.toThrow());
  it('a param', () => expect(() => compileSource('@f = (n Integer) -> n + 1\n')).not.toThrow());
  it('a param default, a later param too', () => expect(() => compileSource('@f = (a Integer = b, b Integer = 1) -> a + b\n')).not.toThrow());
  it('a lambda param', () => expect(() => compileSource('@f = {\n  g = (z Integer) -> z + 1\n  return g(1)\n}\n')).not.toThrow());
  it('a local function, in itself', () => expect(() => compileSource('@f = {\n  g = (n Integer) -> {\n    if n == 0 { return 0 }\n    return g(n - 1)\n  }\n  return g(3)\n}\n')).not.toThrow());
  it('a destructure', () => expect(() => compileSource('@f = (n Integer) -> {\n  a Integer, b Integer = (n, 2)\n  return a + b\n}\n')).not.toThrow());
  it('a cell of the actor', () => expect(() => compileSource('total *Integer = 4\n@f = () -> total\n')).not.toThrow());
  it('a constant of the actor', () => expect(() => compileSource('limit = 4\n@f = () -> limit\n')).not.toThrow());
  it('a function of the actor, declared below', () => expect(() => compileSource('@f = () -> h()\nh = () -> 1\n')).not.toThrow());
  it('a class', () => expect(() => compileSource('C = () -> *{ @ping = () -> 1 }\n@f = {\n  c = C()\n  return c.ping()\n}\n')).not.toThrow());
  it('a type', () => expect(() => compileSource('term Point(Integer, Integer)\n@f = () -> Point(1, 2)\n')).not.toThrow());
  it('a `use` later in the file', () => expect(() => compileSource('@f = () -> Svc.n()\nuse Svc = "./svc" as { n () -> (Integer) }\n')).not.toThrow());
  it('a dependency destructure', () => expect(() => compileSource('use :n = "./svc" as { n () -> (Integer) }\n@f = () -> n()\n')).not.toThrow());
  it('an enclosing actor\'s cell, from a nested class', () => expect(() => compileSource('total *Integer = 4\nW = () -> *{ @get = { return total } }\n@f = () -> 1\n')).not.toThrow());
  it('an enclosing class\'s cell, from a class inside it', () => expect(() => compileSource('O = () -> *{\n  n *Integer = 1\n  I = () -> *{ @get = { return n } }\n  @f = () -> 1\n}\n@g = () -> 1\n')).not.toThrow());
  it('a builtin namespace', () => expect(() => compileSource('@f = (t Text) -> Text.upper(t)\n')).not.toThrow());
  it('a param that shadows a builtin namespace', () => expect(() => compileSource('@f = (Math Integer) -> Math + 1\n')).not.toThrow());
  it('`self`', () => expect(() => compileSource('@f = () -> self\n')).not.toThrow());
  it('`class`', () => expect(() => compileSource('C = () -> *{ @twin = () -> class() }\n@f = () -> 1\n')).not.toThrow());
  it('`base`', () => expect(() => compileSource('T = () -> *{ h = () -> 1 }\nU = T ^ *{ @g = () -> base::h() }\n@f = () -> 1\n')).not.toThrow());
});

describe('a cell is bound before its line', () => {
  const script = `
    @get = { return later }
    later *Integer = 7
  `;

  it('a function reading it runs after', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 7, to: 'c' } },
    );
  });
});
