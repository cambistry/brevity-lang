import { compileTree } from '../helpers.js';

const DOC = {
  public: { top: ['=f', { re: 'Integer', writes: false }] },
  ':s': {
    public: {
      n: ['=f', { re: 'Integer', writes: false }],
      get: ['=f', { re: 'Integer', writes: false }],
      add: ['=f', { args: ['=', 'Integer', { by: 'Integer' }], re: 'Integer', writes: false }],
      twice: ['=f', { args: 'Integer', re: 'Integer', writes: false }],
      'note.': ['=f', { writes: true }],
    },
    ':n': {
      public: { $get: ['=f', { re: 'Integer', writes: false }], $set: ['=f', { args: 'Integer', writes: true }] },
    },
    ':inner': { public: { ping: ['=f', { re: 'Integer', writes: false }] } },
  },
  ':Box': {
    public: { $new: ['=f', { args: 'Integer', re: ['&', ':Box'], writes: false }] },
    instance: { ':tally': { public: { get: ['=f', { re: 'Integer', writes: false }] } } },
  },
};

const remotes = [{ path: './svc', service: DOC }];

describe('a call through a sub-service is checked against the document', () => {
  it('an unknown sub-service', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        Svc.nope.get()
        return 1
      }
    `, { remotes })).toThrow(/'Svc' has no sub-service 'nope'/);
  });

  it('an unknown member of a sub-service', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        Svc.s.nope()
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s' has no function 'nope'/);
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        Svc.s.inner.nope()
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s.inner' has no function 'nope'/);
  });

  it('an unknown member through a bound local', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        x = Svc.s
        x.nope()
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s' has no function 'nope'/);
  });

  it('an arity mismatch', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        Svc.s.get(1)
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s.get\(\)' arguments don't match any signature/);
  });

  it('a type mismatch', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        Svc.s.add("a", by: 3)
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s.add\(\)' arguments don't match any signature: .*positional arg 1: expected Integer, got Text/);
  });

  it('the result has the type the document gives', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        v Text = Svc.s.inner.ping()
        return 1
      }
    `, { remotes })).toThrow(/Integer/);
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        v Text = Svc.s.get()
        return 1
      }
    `, { remotes })).toThrow(/Integer/);
  });
});

describe('what a call through a sub-service does to its caller', () => {
  it('a write through one is named for its path', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        Svc.s.note...
        return 1
      }
    `, { remotes })).toThrow(/'@go' writes \(Svc\.s\.note\.\(…\)\)/);
  });
});

// An actor of a class in the document has its own sub-services (`__types.Box.services`):
// `b.tally.get()` is `get` to `<b's address>:tally`.
describe('a call through a sub-service of a class\'s actor', () => {
  it('is checked against the class\'s sub-services', () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        b = Svc.Box(1)
        b.nope.get()
        return 1
      }
    `, { remotes })).toThrow(/'b' has no sub-service 'nope'/);
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        b = Svc.Box(1)
        b.tally.nope()
        return 1
      }
    `, { remotes })).toThrow(/'b.tally' has no function 'nope'/);
    expect(() => compileTree(`
      use Svc = "./svc"
      @go = {
        b = Svc.Box(1)
        v Text = b.tally.get()
        return 1
      }
    `, { remotes })).toThrow(/Integer/);
  });
});
