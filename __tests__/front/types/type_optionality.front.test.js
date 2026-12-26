import { compileTree } from '../helpers.js';

describe('type defaults — declarations', () => {
  it('a default is of its field\'s type', () => {
    expect(() => compileTree(`
      term Prefs(size: Integer = "big")
      @go = () -> 1
    `)).toThrow("'term Prefs': field 'size''s default isn't an Integer");
  });

  it('a default is a literal', () => {
    expect(() => compileTree(`
      term Prefs(size: Integer = 1 + 2)
      @go = () -> 1
    `)).toThrow("A field's default is a literal (line 2)");
  });

  it('no field is marked optional but by its default', () => {
    expect(() => compileTree(`
      term Prefs(? size: Integer)
      @go = () -> 1
    `)).toThrow();
  });
});

describe('type defaults — construction', () => {
  it('a field with no default is given', () => {
    expect(() => compileTree(`
      term User(Text, nickname: Text?)
      @go = {
        u = User()
        return result: 1
      }
    `)).toThrow();
  });
});

describe('a nullable param defaults to null', () => {
  it('not when a required positional follows it', () => {
    expect(() => compileTree(`
      f = (a Text?, b Integer) -> b
      @go = () -> { v Integer = f(1); return v }
    `)).toThrow();
  });
});

describe('types show their optional fields bracketed', () => {
  it('in a message', () => {
    expect(() => compileTree(`
      term Btn(on: (Integer, [Text]) -> ())
      @go = () -> { b = Btn(on: 3); return 1 }
    `)).toThrow('(Integer, [Text]) -> ()');
  });
});
