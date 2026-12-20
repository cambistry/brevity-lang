import { compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Class `*` constructor syntax.
//
// Forms covered:
//   Braced (a function answering an actor literal, `*{ … }` or `actor { … }`):
//     Cls = (params) -> *{ body }  |  Cls = () -> *{ body }  |  Cls = (params) -> { …; *{ body } }
//   Lineal (the members run to the closer, `end Cls`, or the end of the file):
//     Cls = *(params) -->        Cls = *(
//       body                       params, one per line
//     end Cls                    ) -->
//                                  body
//                                end Cls
//   `Cls <<` opens an overload clause in either form.
//   Subclass forms:
//     Sub = Base ^ (params) -> *{ body }
//     Sub = Base ^ *{ body }
//   Public `@` (its closer, `end @Cls`):
//     @Cls = (params) -> *{ body }
//   Service coercion:
//     Coerced = Thing as (p: Type) -> *{ iface }
//   File-level header (params; DI is `use`):
//     ( value: Integer ) -> *{ body }  |  *( value: Integer ) -->
// ═══════════════════════════════════════════════════════════════════════════════

describe('class (params) -> *{...} — delimited with-params', () => {
  it('single param', () => {
    expect(() => compileSource(`
      Counter = (start Integer) -> *{
        count *Integer = start
        @get = () -> value: count
      }
      @test = {
        c = Counter(0)
        :value Integer = c.get()
        return :value
      }
    `)).not.toThrow();
  });

  it('multiple params', () => {
    expect(() => compileSource(`
      Pair = (a Integer, b Integer) -> *{
        @sum = () -> total: (a + b)
      }
      @test = {
        p = Pair(3, 4)
        :total Integer = p.sum()
        return :total
      }
    `)).not.toThrow();
  });

  it('the arrow: (params) -> *{ body }', () => {
    expect(() => compileSource(`
      Counter = (start Integer) -> *{
        @get = () -> value: start
      }
      @test = () -> 1
    `)).not.toThrow();
  });

  it('space between `*` and `{`', () => {
    expect(() => compileSource(`
      Counter = (start Integer) -> * {
        @get = () -> value: start
      }
      @test = () -> 1
    `)).not.toThrow();
  });

  it('a parenthesized expression times a value is still multiplication', () => {
    expect(() => compileSource(`
      a = 2
      x = (a) * 3
      @test = () -> 1
    `)).not.toThrow();
  });

  it('rejects `=` immediately before `*{`', () => {
    expect(() => compileSource(`
      Bad = (x Integer) = () -> *{
        @get = () -> v: x
      }
    `)).toThrow();
  });
});

describe('class * — no-params brace', () => {
  it('* { body }', () => {
    expect(() => compileSource(`
      Greeter = () -> *{
        @hello = () -> greeting: "hi"
      }
      @test = () -> 1
    `)).not.toThrow();
  });

  it('*{ body } (no space)', () => {
    expect(() => compileSource(`
      Greeter = () -> *{
        @hello = () -> greeting: "hi"
      }
      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('class — lineal, `-->`', () => {
  it('Cls = *() --> … end Cls', () => {
    expect(() => compileSource(`
      Greeter = *() -->
        @hello = () -> greeting: "hi"
      end Greeter
      @test = () -> 1
    `)).not.toThrow();
  });

  it('Cls = *(params) --> … end Cls, params one per line', () => {
    expect(() => compileSource(`
      Pair = *(
        a Integer
        b Integer
      ) -->
        @total = () -> sum: a + b
      end Pair
      @test = () -> 1
    `)).not.toThrow();
  });

  it('a body opening with a param-shaped cell declaration', () => {
    expect(() => compileSource(`
      Counter = *() -->
        count *Integer = 0
        @get = () -> value: count
      end Counter
      @test = () -> 1
    `)).not.toThrow();
  });

  it('a nested lineal class closes before its outer one', () => {
    expect(() => compileSource(`
      Outer = *() -->
        Inner = *() -->
          @hi = () -> greeting: "hi"
        end Inner
        @get = () -> ok: "ok"
      end Outer
      @test = () -> 1
    `)).not.toThrow();
  });

  it('Cls << *(params) --> (overload)', () => {
    expect(() => compileSource(`
      Box = (value Integer) -> *{ @get = () -> value }
      Box << *(
        label Text
      ) -->
        @get = () -> 0
      end Box
      @test = () -> 1
    `)).not.toThrow();
  });

  it('@Cls = *(params) --> … end @Cls', () => {
    expect(() => compileSource(`
      @Counter = *(
        start Integer
      ) -->
        @get = () -> value: start
      end @Counter
      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('class — forms that are no header', () => {
  it('a lone `*`, a body, and a `.`', () => {
    expect(() => compileSource(`
      Greeter =
        *
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('a lone `*`, params, a lone `*`, a body', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      Greeter = * =
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('Cls * = body .', () => {
    expect(() => compileSource(`
      Greeter * =
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('Cls=*=', () => {
    expect(() => compileSource(`
      Greeter=*=
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });

  it('Cls*=', () => {
    expect(() => compileSource(`
      Greeter*=
        @hello = () -> greeting: "hi"
        .
      @test = () -> 1
    `)).toThrow();
  });
});

describe('class () -> *{...} — empty params via parens', () => {
  it('() -> *{ body }', () => {
    expect(() => compileSource(`
      Greeter = () -> *{
        @hello = () -> greeting: "hi"
      }
      @test = () -> 1
    `)).not.toThrow();
  });

  it('-> *{ body } (arrow, no params)', () => {
    expect(() => compileSource(`
      Greeter = () -> *{
        @hello = () -> greeting: "hi"
      }
      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('class (...) -> *{...} — subclass forms', () => {

  it('Sub = Base ^ (params) -> *{ body }', () => {
    expect(() => compileSource(`
      Base = (value Integer) -> *{
        @get = () -> result: value
      }
      Sub = Base ^ (value Integer, label Text) -> *{
        super(value)
        @label = () -> :label
      }
      @test = () -> 1
    `)).not.toThrow();
  });

  it('Sub = Base ^ (params) -> *{ body } reaches the parent layer with base', () => {
    expect(() => compileSource(`
      Base = (x Integer) -> *{
        @x = () -> v: x
      }
      Wrap = Base ^ (x Integer, y Integer) -> *{
        super(x)
        @y = () -> v: y
        @both = {
          :v Integer = base.x()
          return v: v + y
        }
      }
      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('public class @Cls = (...) -> *{...}', () => {
  it('@Cls = (params) -> *{ body }', () => {
    expect(() => compileSource(`
      @Counter = (start Integer) -> *{
        count *Integer = start
        @get = () -> value: count
      }
      @test = () -> 1
    `)).not.toThrow();
  });

  it('@Cls = () -> *{ body }  (no params)', () => {
    expect(() => compileSource(`
      @Greeter = () -> *{
        @hello = () -> greeting: "hi"
      }
      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('service coercion — `as *(...)`', () => {
  it('Coerced = Alias as (p: Type) -> *{ iface }', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      Coerced = Thing as (a: Integer) -> *{ get () -> (value: Integer) }
      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('file-level header — lineal', () => {
  it('single named scalar param', () => {
    expect(() => compileSource(`
      *(
        value: Integer
      ) -->

      @get = () -> :value
    `)).not.toThrow();
  });

  it('multiple named scalar params, one per line', () => {
    expect(() => compileSource(`
      *(
        name: Text
        count: Integer
      ) -->

      @label = () -> line: name
    `)).not.toThrow();
  });

  it('inline manifest class: (Alias) (p: Type) -> *{ iface }', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ get () -> (value: Integer) }
      use start Integer = start

      t = Thing(a: start)
      @go = { :value Integer = t.get(); return :value }
    `)).not.toThrow();
  });

  it('delimited: ( deps ) -> *{ body }', () => {
    expect(() => compileSource(`
      ( value: Integer ) -> *{
        @get = () -> :value
      }
    `)).not.toThrow();
  });

});

describe('hard error — old `<...>` syntax', () => {
  it('rejects Cls = <params> { body }', () => {
    expect(() => compileSource('Counter = <start Integer> {\n  @get = () -> v: start\n}\n@test = () -> 1\n')).toThrow();
  });

  it('rejects @Cls = <params> { body }', () => {
    expect(() => compileSource('@Counter = <start Integer> {\n  @get = () -> v: start\n}\n@test = () -> 1\n')).toThrow();
  });

  it('rejects file-level <...> header', () => {
    expect(() => compileSource('< :value Integer >\n=\n\n@get = () -> :value\n')).toThrow();
  });

  it('rejects file-level <...> header with deps', () => {
    expect(() => compileSource('<\n  "./thing": Thing #\n>\n=\n\n@test = () -> 1\n')).toThrow();
  });

  it('rejects old service coercion as *(p: Type)', () => {
    // Build with concatenation so the conversion script can't rewrite the
    // literal old-syntax fixture.
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      C = (n Integer) *{ @n = () -> n }
    `)).toThrow();
  });

  it('an overload clause', () => {
    expect(() => compileSource(`
      C = (n Integer) -> *{ @n = () -> n }
      C << (t Text) *{ @n = () -> 0 }
    `)).toThrow();
  });

  it('a layer', () => {
    expect(() => compileSource(`
      T = (n Integer) -> *{ @n = () -> n }
      D = T ^ (n Integer) *{ super(n) }
    `)).toThrow();
  });

  it('a constructor profile', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) *{ get () -> (value: Integer) }
      @go = () -> 1
    `)).toThrow();
  });

  it('a file header', () => {
    expect(() => compileSource(`
      ( value: Integer ) *{ @get = () -> value }
    `)).toThrow();
  });
});
