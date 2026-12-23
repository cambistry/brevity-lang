import { compileSource, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Lineal constructor grammar — `Name = *(params) -->` (params on one line, or one per
// line), then the members, to the closer `end Name` or the end of the file. With no
// params, `*() -->`, its `-->` on the same line or the next.
// ═══════════════════════════════════════════════════════════════════════════════

describe('lineal class grammar — accepted forms', () => {
  it('Cls = *(params) --> … end Cls', () => {
    expect(() => compileSource(`
      Box = *(value Integer) -->
        @get = () -> result: value
      end Box

      @test = { b = Box(7); :result = b.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('params one per line', () => {
    expect(() => compileSource(`
      Box = *(
        value Integer
        label Text
      ) -->
        @get = () -> result: value
      end Box

      @test = { b = Box(7, "x"); :result = b.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('*() with `-->` on the next line', () => {
    expect(() => compileSource(`
      Box = *()
      -->
        @get = () -> result: 1
      end Box

      @test = { b = Box(); :result = b.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('a public class closes with end @Cls', () => {
    expect(() => compileSource(`
      @Box = *(value Integer) -->
        @get = () -> result: value
      end @Box

      @test = { b = @Box(7); :result = b.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('Cls << *(params) --> (overload form)', () => {
    expect(() => compileSource(`
      Box = (value Integer) -> *{
        @get = () -> result: value
      }

      Box << *(
        label Text
      ) -->
        @get = () -> result: 0
      end Box

      @test = 1
    `)).not.toThrow();
  });

  it('blank lines and lineal members inside: each member closes first', () => {
    expect(() => compileSource(`
      Box = *(value Integer) -->
        n *Integer = value

        @bump! = (k Integer) -->
          n <- n + k
        end @bump!

        @get = () -> result: n
      end Box

      @test = 1
    `)).not.toThrow();
  });

  it('end-to-end runtime: Cls = *(params) --> … end Cls', async () => {
    await expectBehavior(`
      Box = *(
        value Integer
      ) -->
        @get = () -> result: value
      end Box

      @test = { b = Box(99); :result = b.get(); return :result as Integer }
    `,
      { input: { id: '1', op: 'test', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 99 }, to: 'c' } },
    );
  });

  it('end-to-end runtime: no params, *() --> … end Cls', async () => {
    await expectBehavior(`
      Box = *() -->
        @get = () -> result: 5
      end Box

      @test = { b = Box(); :result = b.get(); return :result as Integer }
    `,
      { input: { id: '1', op: 'test', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 5 }, to: 'c' } },
    );
  });
});

