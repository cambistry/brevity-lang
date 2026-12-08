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
      Box = *(value Integer) -> {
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
      { input: { id: '1', op: 'test', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 99 }], to: 'c' } },
    );
  });

  it('end-to-end runtime: no params, *() --> … end Cls', async () => {
    await expectBehavior(`
      Box = *() -->
        @get = () -> result: 5
      end Box

      @test = { b = Box(); :result = b.get(); return :result as Integer }
    `,
      { input: { id: '1', op: 'test', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
    );
  });
});

describe('lineal class grammar — rejected forms', () => {
  it('a lone `*`, params, a lone `*` is no header', () => {
    expect(() => compileSource(`
      Box =
        *
        value Integer
        *
        @get = () -> result: value
    `)).toThrow();
  });

  it('a closer that names another binding', () => {
    expect(() => compileSource(`
      Box = *(value Integer) -->
        @get = () -> result: value
      end Bxo
    `)).toThrow("'end Bxo' doesn't close 'Box': write 'end Box'");
  });

  it('an outer closer while an inner body is open', () => {
    expect(() => compileSource(`
      Box = *(value Integer) -->
        @get = () -->
          value
      end Box
      end @get
    `)).toThrow("'end Box' closes 'Box' while '@get' is open: close '@get' first, with 'end @get'");
  });

  it('a lineal body starts on the line after its `-->`', () => {
    expect(() => compileSource(`
      @get = () --> x Integer = 1
        return x
      end @get
    `)).toThrow("A lineal body starts on the line after its '-->', got IDENT 'x'");
  });

  it('a closer starts its line', () => {
    expect(() => compileSource(`
      @echo = (msg: Text) -->
        return :msg      end @echo
    `)).toThrow("Expected 'end @echo' on a line of its own to close '@echo', got KEYWORD 'end'");
  });

  it('a lineal body takes a binding to name it', () => {
    expect(() => compileSource(`
      xs *List[Integer] = [1]
      @go = {
        r List[Integer] = over(xs) (x) -->
          x
        end x
        return r
      }
    `)).toThrow("A lineal body ('-->') is closed by its binding's name, so it needs one: 'f = (x) -->', then 'end f'");
  });
});
