import { expectBehavior } from '../helpers.js';

// `class(…)` in an inherited function builds self's class at run time: a subclass's instance
// running its parent's function builds the subclass (src/call_to.js, `{ kind: 'self', name:
// 'class' }`; notes/class-scope-and-inheritance-2026-11-16.md, `class` is `self::class`). The
// parent's own instance builds the parent.

const SCRIPT = `
Box = (n Integer) -> *{
  @get = { return n }
  @who = { return "box" }
  @copy = { c = class(n + 1); return c.who(), c.get() }
  @chained = { return class(n + 1).who() }
  @inList = { cs = [class(n + 1)]; c = List.first(cs) as Box; return c.who() }
}
Sub = Box ^ (n Integer) -> *{
  super(n)
  @who = { return "sub" }
}
@viaSub = { s = Sub(1); return ...s.copy() }
@viaBox = { b = Box(1); return ...b.copy() }
@chained = { s = Sub(1); return s.chained() }
@inList = { s = Sub(1); return s.inList() }
`;

describe('`class(…)` in an inherited function', () => {
  it('builds the subclass from a subclass instance', async () => {
    await expectBehavior(SCRIPT,
      { input: { id: '1', op: 'viaSub', fr: 'c' } },
      { output: { id: '1', re: ['sub', 2], ty: ['Text', 'Integer'], to: 'c' } });
  });

  it('builds the parent from a parent instance', async () => {
    await expectBehavior(SCRIPT,
      { input: { id: '1', op: 'viaBox', fr: 'c' } },
      { output: { id: '1', re: ['box', 2], ty: ['Text', 'Integer'], to: 'c' } });
  });

  it('builds the subclass in a chained call', async () => {
    await expectBehavior(SCRIPT, { input: { id: '1', op: 'chained', fr: 'c' } }, { output: { id: '1', re: 'sub', ty: 'Text', to: 'c' } });
  });
  it('builds the subclass in a list', async () => {
    await expectBehavior(SCRIPT, { input: { id: '1', op: 'inList', fr: 'c' } }, { output: { id: '1', re: 'sub', ty: 'Text', to: 'c' } });
  });
});

// The instance a class's function replies is called as any instance is: one it builds by its
// class's name, by `class(…)`, and one a subclass's instance builds.
describe("an instance a class's function replies", () => {
  const script = `
    Box = (n Integer) -> *{
      @get = { return n }
      @who = { return "box" }
      @mkBox = { return Box(n + 1) }
      @mkClass = { return class(n + 1) }
    }
    Sub = Box ^ (n Integer) -> *{
      super(n)
      @who = { return "sub" }
    }
    @replied = { b = Box(1); c = b.mkBox(); return c.who(), c.get() }
    @repliedClass = { b = Box(1); c = b.mkClass(); return c.who(), c.get() }
    @fromSub = { s = Sub(1); c = s.mkClass(); return c.who(), c.get() }
    @fromSubBox = { s = Sub(1); c = s.mkBox(); return c.who(), c.get() }
  `;

  it('is called', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'replied', fr: 'c' } },
      { output: { id: '1', re: ['box', 2], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'repliedClass', fr: 'c' } },
      { output: { id: '2', re: ['box', 2], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '3', op: 'fromSub', fr: 'c' } },
      { output: { id: '3', re: ['sub', 2], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '4', op: 'fromSubBox', fr: 'c' } },
      { output: { id: '4', re: ['box', 2], ty: ['Text', 'Integer'], to: 'c' } });
  });
});
