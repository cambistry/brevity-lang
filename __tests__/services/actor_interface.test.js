import { compileSource } from '../helpers.js';

// ── `!` classes and return paths ─────────────────────────────────────────────

describe('class interface — a class named with `!`', () => {
  // A class named with `!` has to write while constructing.

  it('the annotation is the class name without `!`', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as {
        note. () => .
      }
      W! = () -> *{
        Svc.note...
        @get = { return 1 }
      }
      @go! = {
        x W = W!()
        n Integer = x.get()
        return n
      }
    `)).not.toThrow();
  });

  it('passes its effect to a subclass', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as {
        note. () => .
      }
      W! = () -> *{
        Svc.note...
      }
      S! = W! ^ *{}
      @go! = {
        S!()
      }
    `)).not.toThrow();
  });

  it('a subclass may be purer than a foreign parent\'s `!` member', () => {
    const docs = { remotes: [{ path: 'Svc', service: {
      ':Base': {
        public: { $new: ['=f', { re: ['&', ':Base'], writes: false }] },
        instance: { public: { 'g!': ['=f', { re: ':*', writes: true }] } },
      },
    } }] };
    expect(() => compileSource(`
      use Svc
      C = Base ^ *{
        @g! = { return self }
      }
      @go = { return 1 }
    `, docs)).not.toThrow();
  });

  it('a doc\'s writing constructor passes its effect too', () => {
    expect(() => compileSource(`
      use Svc
      S = Base ^ *{}
      @go = { return 1 }
    `, { remotes: [{ path: 'Svc', service: { ':Base': { public: { $new: ['=f', { re: ['&', ':Base'], writes: false }] }, instance: {} } } }] })).not.toThrow();
  });
});

describe('class interface — chaining on a mixed return', () => {
  const MIXED = { remotes: [{ path: 'Svc', service: {
    public: {
      'go!': ['=f', { re: ['=or', 'Integer', ':*'], writes: true }],
      'next!': ['=f', { re: ':*', writes: true }],
    },
  } }] };

  it('a mixed call can still be bound, or end a chain', () => {
    expect(() => compileSource(`
      use Svc
      @run! = {
        v = Svc.go!()
        Svc.next!().go!()
      }
    `, MIXED)).not.toThrow();
  });

  it('a remote that only returns self still chains', () => {
    expect(() => compileSource(`
      use Svc
      @run! = { Svc.next!().next!() }
    `, MIXED)).not.toThrow();
  });
});
