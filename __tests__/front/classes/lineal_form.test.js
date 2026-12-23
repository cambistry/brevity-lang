import { compileTree } from '../helpers.js';

describe('lineal class grammar — rejected forms', () => {
  it('a lone `*`, params, a lone `*` is no header', () => {
    expect(() => compileTree(`
      Box =
        *
        value Integer
        *
        @get = () -> result: value
    `)).toThrow();
  });

  it('a closer that names another binding', () => {
    expect(() => compileTree(`
      Box = *(value Integer) -->
        @get = () -> result: value
      end Bxo
    `)).toThrow("'end Bxo' doesn't close 'Box': write 'end Box'");
  });

  it('an outer closer while an inner body is open', () => {
    expect(() => compileTree(`
      Box = *(value Integer) -->
        @get = () -->
          value
      end Box
      end @get
    `)).toThrow("'end Box' closes 'Box' while '@get' is open: close '@get' first, with 'end @get'");
  });

  it('a lineal body starts on the line after its `-->`', () => {
    expect(() => compileTree(`
      @get = () --> x Integer = 1
        return x
      end @get
    `)).toThrow("A lineal body starts on the line after its '-->', got IDENT 'x'");
  });

  it('a closer starts its line', () => {
    expect(() => compileTree(`
      @echo = (msg: Text) -->
        return :msg      end @echo
    `)).toThrow("Expected 'end @echo' on a line of its own to close '@echo', got KEYWORD 'end'");
  });

  it('a lineal body takes a binding to name it', () => {
    expect(() => compileTree(`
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
