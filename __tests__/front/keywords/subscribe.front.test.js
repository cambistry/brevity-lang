import { compileTree } from '../helpers.js';

describe('sub — compile errors', () => {
  it('a method spelling of a subscription is an ordinary bad call', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { c.val.subscribe (v) { last <- v } }
    `)).toThrow();
  });

  it('a method spelling with args is an ordinary bad call', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { c.val.subscribe(p: 1) (v) -> { last <- v } }
    `)).toThrow();
  });

  it('`subscribe` called as a function is an ordinary bad call', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { subscribe(c.val) (v) -> { last <- v } }
    `)).toThrow();
  });

  it('a reference names a function', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { sub c.val, &nothing }
    `)).toThrow("'sub' with '&nothing': 'nothing' is not a function here");
  });
});
