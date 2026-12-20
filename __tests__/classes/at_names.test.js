import { compileSource, expectBehavior } from '../helpers.js';

// Inside an actor, `a`, `@a` and `#a` are different names, for functions and classes
// (notes/session-2026-11-02-at-names.md); outside, only `@a` is seen.

describe('a, @a and #a are different names — compile time', () => {
  it('untracked names the one it spells', () => {
    expect(() => compileSource('a *Integer = 0\n@a *Integer = 0\nuntracked a\n@g = { @a <- 2 }\n'))
      .toThrow("'@g' writes (@a <- …), so it must be named '@g!' or '@g.'");
  });

  it('a class used as a value is the one it names', () => {
    expect(() => compileSource('@Box = () -> *{ @who = () -> "p" }\n@f = () -> Box\n'))
      .toThrow("'Box' isn't in scope — the public class is '@Box' (line 2)");
  });

  it('a tag names the class it spells', () => {
    expect(() => compileSource('@Box = (value: Integer) -> *{\n  @get = () -> value\n}\n@f = {\n  b = <Box value={42} />\n  return 1\n}\n'))
      .toThrow("'Box' isn't in scope — the public class is '@Box' (line 5)");
  });

  it('a tag with @ names the public class, as @Box(…) does', () => {
    expect(() => compileSource('Box = (value: Integer) -> *{\n  @get = () -> value\n}\n@f = {\n  b = <@Box value={42} />\n  return 1\n}\n'))
      .toThrow("'@Box' is not defined (line 5)");
  });

  it('two classes can\'t differ only by case', () => {
    expect(() => compileSource('Box = () -> *{ @who = () -> "B" }\nbox = () -> *{ @who = () -> "b" }\n@f = () -> 1\n'))
      .toThrow("'box' and 'Box' differ only by case: give one of them another name");
  });
});

describe('a, @a and #a are different names — at runtime', () => {
  const script = `
    helper = () -> 3
    W = () -> *{
      @helper = () -> 4
      @file = { x Integer = helper(); return x }
      @own = { x Integer = @helper(); return x }
    }
    @Box = () -> *{ @who = () -> "p" }
    a = @Box()
    b = @Box()
    @viaFile = {
      w = W()
      k Integer = w.file()
      return k
    }
    @viaOwn = {
      w = W()
      k Integer = w.own()
      return k
    }
  `;

  it('a class calls its file\'s helper by the bare name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaFile', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a class calls its own @helper by that name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaOwn', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  // Each actor has its ID as it's made (notes/instance-address-at-new-2026-11-30.md): two
  // built in the file come before the one $new makes, on every target.
  it('#new numbers its actor after those already made', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:3>', ty: ':Box', to: 'c', fr: ':Box' } },
    );
  });
});
