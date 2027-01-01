import { compileTree } from '../helpers.js';

describe('class interface — a class named with `!`', () => {
  it('the annotation is checked against the class', () => {
    expect(() => compileTree(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go! = {
        x W = W!()
        n Integer = x.nope()
        return n
      }
    `)).toThrow(/'W' has no method 'nope'/);
  });

  it('errors name the class, not an internal identifier', () => {
    expect(() => compileTree(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go! = {
        x = W!()
        n Integer = x.nope()
        return n
      }
    `)).toThrow(/'W' has no method 'nope'/);
  });

  it('is constructed with its `!`', () => {
    expect(() => compileTree(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go = {
        x = W()
        return 1
      }
    `)).toThrow(/'W' writes while constructing, so call it 'W!'/);
  });

  it('can\'t share a name with a class without one', () => {
    expect(() => compileTree(`
      W! = () -> *{}
      W = () -> *{}
      @go = { return 1 }
    `)).toThrow(/'W' and 'W!' are both declared/);
    expect(() => compileTree(`
      @W! = () -> *{}
      @W = () -> *{}
    `)).toThrow(/'@W' and '@W!' are both declared/);
  });

  it('is inherited from with its `!`', () => {
    expect(() => compileTree(`
      W! = () -> *{}
      S! = W ^ *{}
      @go = { return 1 }
    `)).toThrow(/'W' is named 'W!'/);
  });

  it('passes its effect to a subclass', () => {
    expect(() => compileTree(`
      use Svc = "./svc" as {
        note. () => .
      }
      W! = () -> *{
        Svc.note...
      }
      S = W! ^ *{}
      @go = { return 1 }
    `)).toThrow(/Class 'S' inherits from 'W!'.*must be named 'S!'/);
  });

  it('must write while constructing', () => {
    expect(() => compileTree(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go = { return 1 }
    `)).toThrow(/Class 'W!' never writes while constructing, so it shouldn't be named with '!'/);
  });

  it('writing its own cells while constructing isn\'t a write', () => {
    expect(() => compileTree(`
      W! = () -> *{
        n *Integer = 0
        n <- 1
      }
      @go = { return 1 }
    `)).toThrow(/never writes while constructing/);
  });

  it('a doc\'s writing constructor passes its effect too', () => {
    expect(() => compileTree(`
      use Svc
      S = Base ^ *{}
      @go = { return 1 }
    `, { remotes: [{ path: 'Svc', service: { ':Base': { public: { $new: ['=f', { re: ['&', ':Base'], writes: true }] }, instance: {} } } }] })).toThrow(/Class 'S' inherits from 'Base'/);
  });
});

describe('class interface — chaining on a mixed return', () => {
  const MIXED = { remotes: [{ path: 'Svc', service: {
    public: {
      'go!': ['=f', { re: ['=or', 'Integer', ':*'], writes: true }],
      'next!': ['=f', { re: ':*', writes: true }],
    },
  } }] };

  it('is an error locally', () => {
    expect(() => compileTree(`C = () -> *{
      n *Integer = 0
      @go! = (b Boolean) -> {
        n <- 1
        if b { return 1 }
        return self
      }
      @get = { return n }
    }
    @run! = {
      v Integer = C().go!(true).get()
      return v
    }`)).toThrow(/'go!' returns a value here.*bind it first/);
  });

  it('is an error on a remote whose doc states it', () => {
    expect(() => compileTree(`
      use Svc
      @run! = { Svc.go!().next!() }
    `, MIXED)).toThrow(/'go!' returns a value here.*bind it first/);
  });

  it('is an error further along a remote chain', () => {
    expect(() => compileTree(`
      use Svc
      @run! = { Svc.next!().go!().next!() }
    `, MIXED)).toThrow(/'go!' returns a value here.*bind it first/);
  });

  it('is an error on a member with no call', () => {
    expect(() => compileTree(`
      use Svc
      @run! = {
        v Integer = Svc.go!().total
        return v
      }
    `, MIXED)).toThrow(/'go!' returns a value here.*bind it first/);
  });
});
