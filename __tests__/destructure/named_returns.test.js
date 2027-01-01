import { compileSource, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `:x = f()` (and `x: v = f()`) destructures f's named `x`. A sole positional
// result does not bind into a named pattern item — bind it by position:
// `x T = f()`. Rejected at compile time when f's returns are statically known
// (a file-level function, or a method defined on an in-file class).
// ═══════════════════════════════════════════════════════════════════════════════

// The runtime cases, one handler each.
const script = `
  f = (n Integer) -> { return value: n }
  double = (n Integer) -> { n * 2 }

  Seven = () -> *{ @seven = { 7 } }
  News = () -> *{
    news *List = ["x"]
    @news = { news }
  }
  Val = () -> *{
    n *Integer = 7
    @get = () -> value: n
  }
  Base = () -> *{
    @get = () -> value: 7
    @seven = { 7 }
  }
  Box = Base ^ *{}

  @keyForm = { value: v Integer = f(7); return a1: v }
  @test = { result Integer = double(21); return :result }
  @seven = { a = Seven(); v Integer = a.seven(); return a1: v }
  @news = { a = News(); a1 List = a.news(); return a1: a1 }
  @newsTyped = { a News = News(); a1 List = a.news(); return a1: a1 }
  @valTyped = { a Val = Val(); :value Integer = a.get(); return a1: value }
  @inheritedNamed = { b = Box(); :value Integer = b.get(); return a1: value }
  @inheritedSeven = { b = Box(); n Integer = b.seven(); return a1: n }
`;

describe('named destructure — accepted', () => {
  it('callee returns the name', () => {
    expect(() => compileSource(`
      f = (n Integer) -> { return value: n }
      @test = { :value Integer = f(1); return :value }
    `)).not.toThrow();
  });

  it('class method returns the name', () => {
    expect(() => compileSource(`
      C = () -> *{ @get = () -> value: 1 }
      @run = { a = C(); :value Integer = a.get(); return :value }
    `)).not.toThrow();
  });

  it('key form extracts a named field into another local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'keyForm', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { a1: 7 } }) },
    );
  });
});

describe('positional result — bind by position', () => {
  it('runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'test', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });
});

describe('positional result of a class method — bind by position', () => {
  it('Integer literal reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'seven', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { a1: 7 } }) },
    );
  });

  it('List cell reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'news', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { a1: 'x' }, ty: { a1: ['=t', 'List', 'Text'] } }) },
    );
  });

  it('typed construction', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'newsTyped', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { a1: 'x' }, ty: { a1: ['=t', 'List', 'Text'] } }) },
    );
  });

  it('typed construction, named return', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'valTyped', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { a1: 7 } }) },
    );
  });
});

// An inherited method is checked against the ancestor that declares it, using
// that ancestor's own state/param types.
describe('return shape — inherited methods', () => {
  it('a subclass override wins over the parent', () => {
    expect(() => compileSource(`
      Base = () -> *{ @get = () -> value: 1 }
      Box = Base ^ *{ @get = { 2 } }
      @run = { b = Box(); n Integer = b.get(); return a1: n }
    `)).not.toThrow();
  });

  it('with two parents, the later one wins', () => {
    expect(() => compileSource(`
      A = () -> *{ @get = () -> value: 1 }
      B = () -> *{ @get = { 2 } }
      C = A ^ B ^ *{}
      @run = { c = C(); n Integer = c.get(); return a1: n }
    `)).not.toThrow();
  });

  it('an inherited named result destructures and runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inheritedNamed', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { a1: 7 } }) },
    );
  });

  it('an inherited positional result binds and runs (empty-bodied subclass)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inheritedSeven', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { a1: 7 } }) },
    );
  });

  describe('manifest classes', () => {
    const shapes = {
      ':Base': {
        public: { $new: ['=f', { re: ['&', ':Base'], writes: false }] },
        instance: {
          public: {
            get: ['=f', { re: { value: 'Integer' }, writes: false }],
            size: ['=f', { re: 'Integer', writes: false }],
          },
        },
      },
      ':Box': {
        extends: [':Base'],
        public: { $new: ['=f', { re: ['&', ':Box'], writes: false }] },
        instance: {
          public: {
            get: ['=f', { re: { value: 'Integer' }, writes: false }],
            size: ['=f', { re: 'Integer', writes: false }],
          },
        },
      },
    };

    it('inherited positional result: positional bind accepted', () => {
      expect(() => compileSource(`
        use Shapes::Box
        @run = { b = Box(); n Integer = b.size(); return a1: n }
      `, { remotes: [{ path: 'Shapes', service: shapes }] })).not.toThrow();
    });
  });
});
