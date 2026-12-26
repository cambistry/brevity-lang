import { compileTree } from '../helpers.js';

describe('a, @a and #a are different names — compile time', () => {
  it('untracked names the one it spells', () => {
    expect(() => compileTree('a *Integer = 0\n@a *Integer = 0\nuntracked a\n@g = { @a <- 2 }\n'))
      .toThrow("'@g' writes (@a <- …), so it must be named '@g!' or '@g.'");
  });

  it('a class used as a value is the one it names', () => {
    expect(() => compileTree('@Box = () -> *{ @who = () -> "p" }\n@f = () -> Box\n'))
      .toThrow("'Box' isn't in scope — the public class is '@Box' (line 2)");
  });

  it('a tag names the class it spells', () => {
    expect(() => compileTree('@Box = (value: Integer) -> *{\n  @get = () -> value\n}\n@f = {\n  b = <Box value={42} />\n  return 1\n}\n'))
      .toThrow("'Box' isn't in scope — the public class is '@Box' (line 5)");
  });

  it('a tag with @ names the public class, as @Box(…) does', () => {
    expect(() => compileTree('Box = (value: Integer) -> *{\n  @get = () -> value\n}\n@f = {\n  b = <@Box value={42} />\n  return 1\n}\n'))
      .toThrow("'@Box' is not defined (line 5)");
  });

  it('two classes can\'t differ only by case', () => {
    expect(() => compileTree('Box = () -> *{ @who = () -> "B" }\nbox = () -> *{ @who = () -> "b" }\n@f = () -> 1\n'))
      .toThrow("'box' and 'Box' differ only by case: give one of them another name");
  });
});
