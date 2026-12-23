import { compileTree } from '../helpers.js';

describe('public function return — compile errors', () => {
  it('same-line field then continuation on next line → ambiguous', () => {
    expect(() => compileTree(`
      @go = (
        a: Integer
        b: Integer
      ) -->
        return :a
        :b
      end @go
    `)).toThrow();
  });

  it('a lineal reply with a statement after it in its body', () => {
    expect(() => compileTree(`
      @go = () -->
        result: x = val()
        return
        :x
        y Integer = 1
      end @go
      val = () -->
        return result: 5
      end val
    `)).toThrow();
  });
});
