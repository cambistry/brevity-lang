import { compileTree } from '../helpers.js';

describe('class (params) -> *{...} — delimited with-params', () => {
  it('rejects `=` immediately before `*{`', () => {
    expect(() => compileTree(`
      Bad = (x Integer) = () -> *{
        @get = () -> v: x
      }
    `)).toThrow();
  });
});

describe('class — forms that are no header', () => {
  it('a lone `*`, a body, and a `.`', () => {
    expect(() => compileTree(`
      Greeter =
        *
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('a lone `*`, params, a lone `*`, a body', () => {
    expect(() => compileTree(`
      Counter =
        *
          start Integer
        *
        @get = () -> value: start
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('* = body .', () => {
    expect(() => compileTree(`
      Greeter = * =
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('Cls * = body .', () => {
    expect(() => compileTree(`
      Greeter * =
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('Cls=*=', () => {
    expect(() => compileTree(`
      Greeter=*=
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('Cls*=', () => {
    expect(() => compileTree(`
      Greeter*=
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });
});

describe('hard error — old `<...>` syntax', () => {
  it('rejects Cls = <params> { body }', () => {
    expect(() => compileTree('Counter = <start Integer> {\n  @get = () -> v: start\n}\n@test = () -> 1\n')).toThrow();
  });

  it('rejects @Cls = <params> { body }', () => {
    expect(() => compileTree('@Counter = <start Integer> {\n  @get = () -> v: start\n}\n@test = () -> 1\n')).toThrow();
  });

  it('rejects file-level <...> header', () => {
    expect(() => compileTree('< :value Integer >\n=\n\n@get = () -> :value\n')).toThrow();
  });

  it('rejects file-level <...> header with deps', () => {
    expect(() => compileTree('<\n  "./thing": Thing #\n>\n=\n\n@test = () -> 1\n')).toThrow();
  });

  it('rejects old service coercion as *(p: Type)', () => {
    // Build with concatenation so the conversion script can't rewrite the
    // literal old-syntax fixture.
    expect(() => compileTree(`
      *(
        "./thing": Thing #
      ) -->

      Coerced = Thing as <:a Integer> -> { get: () -> (value: Integer) }
      @test = () -> 1
    `)).toThrow();
  });
});

// The star leads: a star after the params opens nothing, and fails as any stray
// token does.
// A constructor is a function answering an actor, `(n Integer) -> *{ … }`: the arrow comes
// before the literal (notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md).
describe('the star after the params, without the arrow', () => {
  it('a class', () => {
    expect(() => compileTree(`
      C = (n Integer) *{ @n = () -> n }
    `)).toThrow();
  });

  it('an overload clause', () => {
    expect(() => compileTree(`
      C = (n Integer) -> *{ @n = () -> n }
      C << (t Text) *{ @n = () -> 0 }
    `)).toThrow();
  });

  it('a layer', () => {
    expect(() => compileTree(`
      T = (n Integer) -> *{ @n = () -> n }
      D = T ^ (n Integer) *{ super(n) }
    `)).toThrow();
  });

  it('a constructor profile', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) *{ get () -> (value: Integer) }
      @go = () -> 1
    `)).toThrow();
  });

  it('a file header', () => {
    expect(() => compileTree(`
      ( value: Integer ) *{ @get = () -> value }
    `)).toThrow();
  });
});
