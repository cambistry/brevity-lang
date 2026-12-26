import { compileTree } from '../helpers.js';

describe('public class in its own file', () => {
  it('is checked like any class', () => {
    expect(() => compileTree(`
      @Pub = () -> *{
        @one = { return 5 }
      }
      @go = {
        p = @Pub()
        n Integer = p.nope()
        return n
      }
    `)).toThrow(/has no method 'nope'/);
  });

  it('can\'t be declared twice', () => {
    expect(() => compileTree(`
      @Pub = () -> *{}
      @Pub = () -> *{}
      @go = { return 1 }
    `)).toThrow(/'@Pub' is declared more than once/);
  });

  it('can\'t share a name with a function', () => {
    expect(() => compileTree(`
      @Pub = () -> *{}
      @Pub = { return 1 }
      @go = { return 1 }
    `)).toThrow(/'@Pub' is declared as both a class and a function/);
  });

  it('a bare name doesn\'t reach it', () => {
    expect(() => compileTree(`
      @Pub = () -> *{}
      @go = {
        p = Pub()
        return 1
      }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
    expect(() => compileTree(`
      @Pub = () -> *{}
      p = Pub()
      @go = { return 1 }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
    expect(() => compileTree(`
      @Pub! = () -> *{}
      @go! = {
        p = Pub!()
        return 1
      }
    `)).toThrow(/'Pub!' isn't in scope — the public class is '@Pub!'/);
  });

  it('a bare name doesn\'t reach it as a superclass or a type', () => {
    expect(() => compileTree(`
      @Pub = () -> *{}
      @Sub = Pub ^ *{}
      @go = { return 1 }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
    expect(() => compileTree(`
      @Pub = () -> *{}
      @go = {
        p Pub = @Pub()
        return 1
      }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
    expect(() => compileTree(`
      @Pub = () -> *{}
      @go = (p Pub) -> { return 1 }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
  });

  it('errors name it as it\'s written', () => {
    expect(() => compileTree(`
      @Pub = () -> *{}
      @go = {
        p = @Pub()
        n Integer = p.nope()
        return n
      }
    `)).toThrow(/'@Pub' has no method 'nope'/);
  });
});

describe('Box and @Box are different classes', () => {
  it('@Box is a param\'s type', () => {
    expect(() => compileTree(`
      @Box = () -> *{
        @who = { return "x" }
      }
      @go = (b @Box) -> {
        t Text = b.nope()
        return t
      }
    `)).toThrow(/'@Box' has no method 'nope'/);
  });
});
