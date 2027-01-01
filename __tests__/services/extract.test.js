import { extract, compile } from '../../index.js';

// ── Round-trip: extract → compile ────────────────────────────────────────────

describe('extract + compile — round-trip', () => {
  it('extract interface from A, feed into compile of B', () => {
    const { interface: ifaceA } = extract(`
      @get = (
        url: Text
      ) -->
        return response: "hello"
      end @get
    `);

    const { ast } = extract(`
      use Remote

      @fetch = (
        url: Text
      ) -->
        :response = Remote.get(:url)
        return :response as Text
      end @fetch
    `);

    expect(() => compile(ast, { remotes: [{ path: 'Remote', service: ifaceA.service }] })).not.toThrow();
  });

});

// ── Round-trip with optional args ───────────────────────────────────────────

describe('extract + compile — optional args round-trip', () => {
  it('consumer can call with fewer args when interface shows ?', () => {
    const { interface: ifaceA } = extract(`
      @greet = (
        name: Text
        greeting: Text = "hello"
      ) -->
        return result: (name + " " + greeting)
      end @greet
    `);

    // `greeting` is optional
    expect(ifaceA.service.public.greet).toEqual(['=f', { args: { name: 'Text', greeting: ['=opt', 'Text'] }, re: { result: 'Text' }, writes: false }]);

    const { ast } = extract(`
      use Greeter

      @go = () -->
        :result = Greeter.greet(name: "world")
        return :result as Text
      end @go
    `);

    // Should compile without error — greeting is optional in the interface
    expect(() => compile(ast, { remotes: [{ path: 'Greeter', service: ifaceA.service }] })).not.toThrow();
  });

  it('consumer can call with all args when interface shows ?', () => {
    const { interface: ifaceA } = extract(`
      @add = (
        a Integer
        b Integer = 0
      ) -->
        return (a + b)
      end @add
    `);

    const { ast } = extract(`
      use Math

      @go = () -->
        result Integer = Math.add(1, 2)
        return :result
      end @go
    `);

    expect(() => compile(ast, { remotes: [{ path: 'Math', service: ifaceA.service }] })).not.toThrow();
  });

});

// ── Params document as a remote's constructor signature ─────────────────────

describe('params document — read back as constructor params', () => {
  const remote = extract(`
    *(
      t Text
      limit: Integer
    ) -->
  `).interface;
  const remotes = [{ path: './svc', params: remote.params, service: remote.service }];

  it('accepts a call matching the positional and named params', () => {
    expect(() => compile(extract(`
      use Svc = "./svc"
      @make = () -> Svc("a", limit: 3)
    `).ast, { remotes })).not.toThrow();
  });

  // Its refusal of a call missing one is a front test (extract.front.test.js).
  it('reads past multi-line dependency entries: a call giving them compiles', () => {
    const typed = extract(`
      use DB = "/db" as { get (key: Text) -> (value: Text) }
      use Lib = "./lib" as (a: Integer, b: Text) -> *{ ping. () => . }
      use lim Integer = limit
    `).interface;
    const typedRemotes = [{ path: './svc', params: typed.params, service: typed.service }];
    expect(() => compile(extract(`
      use Svc = "./svc"
      @make = () -> Svc(limit: 3)
    `).ast, { remotes: typedRemotes })).not.toThrow();
  });

});
