import { compileTree } from '../helpers.js';

const DOC = {
  public: {
    plain: ['=f', { re: 'Integer', writes: false }],
    origin: ['=f', { re: ':Mark', writes: false }],
    'bump!': ['=f', { re: ':*', writes: true }],
  },
  types: { ':Mark': { x: 'Integer' }, ':Point': ['=', 'Integer', { y: 'Integer' }] },
  ':Counter': {
    public: { $new: ['=f', { args: ['=', 'Integer', { step: 'Integer' }], re: ['&', ':Counter'], writes: false }] },
    instance: {
      public: {
        get: ['=f', { re: 'Integer', writes: false }],
        'inc!': ['=f', { re: ':*', writes: true }],
      },
    },
  },
  ':W!': {
    public: { $new: ['=f', { re: ['&', ':W!'], writes: true }] },
    instance: { public: { one: ['=f', { re: 'Integer', writes: false }] } },
  },
  ':V': {
    public: { $new: ['=f', { re: ['&', ':V'], writes: false }] },
    instance: {
      public: {
        get: ['=f', { re: ':Point', writes: false }],
        pair: ['=f', { re: { p: ':Point', n: 'Integer' }, writes: false }],
      },
    },
  },
  ':Holder': {
    public: { $new: ['=f', { args: ':Point', re: ['&', ':Holder'], writes: false }] },
    instance: { public: { y: ['=f', { re: 'Anything', writes: false }] } },
  },
  ':Reader': {
    public: { $new: ['=f', { re: ['&', ':Reader'], writes: false }] },
    instance: { public: { get: ['=f', { re: 'Integer', writes: false }] } },
  },
};

const remotes = [{ path: './svc', service: DOC }];

describe('checks', () => {
  it('checks members of the new actor', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      w = Svc.Counter(1, step: 1)
      @go = {
        w.nope()
        return 1
      }
    `, { remotes })).toThrow(/no method 'nope'/);
  });

  it('a class named with ! needs it at the call', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go! = {
        w = Svc.W()
        return 1
      }
    `, { remotes })).toThrow(/has no function 'W'.*W!/);
  });

  it('a class named with ! counts as a write for its caller', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        w = Svc.W!()
        return 1
      }
    `, { remotes })).toThrow(/'@go' writes/);
    expect(() => compileTree(`
      use :W! = "./svc"
      @go = {
        w = W!()
        return 1
      }
    `, { remotes })).toThrow(/'@go' writes/);
  });

  it('a class with a constructor of its own takes its own params; one without, its parent\'s', () => {
    const service = {
      ':Base': {
        public: { $new: ['=f', { args: { a: 'Integer' }, re: ['&', ':Base'], writes: false }] },
        instance: {},
      },
      ':Sub': {
        extends: [':Base'],
        public: { $new: ['=f', { args: { b: 'Integer' }, re: ['&', ':Sub'], writes: false }] },
        instance: {},
      },
      ':Same': {
        extends: [':Base'],
        public: { $new: ['=f', { args: { a: 'Integer' }, re: ['&', ':Same'], writes: false }] },
        instance: {},
      },
    };
    expect(() => compileTree(`
      use :Sub = "./svc"
      @go = {
        s = Sub(a: 1, b: 2)
        return 1
      }
    `, { remotes: [{ path: './svc', service }] })).toThrow(/doesn't match any constructor clause/);
    expect(() => compileTree(`
      use :Same = "./svc"
      @go = {
        s = Same(b: 2)
        return 1
      }
    `, { remotes: [{ path: './svc', service }] })).toThrow(/doesn't match any constructor clause/);
  });
});

// A new actor needn't be bound first: `Svc` is an actor, and this is a message to it.
describe('a new actor used in place', () => {
  it('a param typed as a different class refuses it', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      read = (w W) -> { return w.one() }
      @go = { return read(Svc.Counter(1, step: 1)) }
    `, { remotes })).toThrow(/not assignable to 'W'/);
  });

  it('checks members of the new actor', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = { return Svc.Counter(1, step: 1).nope() }
    `, { remotes })).toThrow(/no method 'nope'/);
  });

  it('a file-level construction can\'t be used in place', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      n Integer = Svc.Counter(1, step: 1).get()
      @go = { return n }
    `, { remotes })).toThrow(/Bind the new 'Counter' first/);
  });

  it('a class named with ! still counts as a write for its caller', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = { return Svc.W!().one() }
    `, { remotes })).toThrow(/'@go' writes/);
  });
});

// `::` names types. A class has no `::` form: `w W` is how to annotate one.
describe('qualified annotations', () => {
  it('a wrong qualified type is refused', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        p Svc::Nope = Svc.origin()
        return 1
      }
    `, { remotes })).toThrow(/Nope/);
  });

  it('an alias that isn\'t in the header is refused', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        p Other::Point = Svc.origin()
        return 1
      }
    `, { remotes })).toThrow(/Other/);
  });

  it('a class has no :: form', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        w Svc::Counter = Svc.Counter(1, step: 1)
        return 1
      }
    `, { remotes })).toThrow(/'Svc::Counter' names a class.*w Counter/);
  });
});
