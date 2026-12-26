import { compileTree } from '../helpers.js';

describe('reaching a type: errors', () => {
  it('a type and a class of the same name in one actor', () => {
    expect(() => compileTree('term Box(Integer)\n@Box = () -> *{}\n@go = () -> 1\n')).toThrow(/^'Box' is declared as both a type and a class$/);
  });

  it('a class\'s type, bare outside the class', () => {
    expect(() => compileTree(`
      W = () -> *{
        term X(Integer)
        @get = () -> 1
      }
      @go = () -> X(1)
    `)).toThrow(/^'X' is a type of 'W' — reach it as 'W::X'$/);
  });

  it('a type reached with a dot', () => {
    expect(() => compileTree(`
      W = () -> *{
        term X(Integer)
        @get = () -> 1
      }
      @go = {
        w = W()
        return w.X(1)
      }
    `)).toThrow(/^'X' is a type, not a message — 'w::X'$/);
  });

  it('a type annotation with a dot', () => {
    expect(() => compileTree(`
      W = () -> *{
        term X(Integer)
        @get = () -> 1
      }
      @go = (p W.X) -> 1
    `)).toThrow(/^Unexpected '\.' in type 'W\.X' \(line 6\)$/);
  });

  it('a type as a value', () => {
    expect(() => compileTree(`
      W = () -> *{
        term X(Integer)
        @get = () -> 1
      }
      @go = {
        t = W::X
        return 1
      }
    `)).toThrow(/^'W::X' is a type, not a value$/);
  });

  it('an actor whose class is not known', () => {
    expect(() => compileTree(`
      W = () -> *{
        term X(Integer)
        @get = () -> 1
      }
      f = (a Anything) -> {
        return a::X(1)
      }
      @go = () -> f(1)
    `)).toThrow(/^Can't tell the class of 'a' in 'a::X'$/);
  });

  it('a class without that type', () => {
    expect(() => compileTree(`
      W = () -> *{
        term X(Integer)
        @get = () -> 1
      }
      @go = () -> W::Nope(1)
    `)).toThrow(/^'W' has no type 'Nope'$/);
  });

  it('two types of one name in one class', () => {
    expect(() => compileTree(`W = () -> *{\n  term X(Integer)\n  term X(Integer)\n}\n@go = () -> 1\n`)).toThrow(/Duplicate type declaration: 'W::X'/);
  });

  it('`::Name (…)` in a class body', () => {
    expect(() => compileTree('W = () -> *{\n  ::X (n Integer)\n}\n')).toThrow(/^Unexpected '::' \(line \d+\)$/);
  });
});
