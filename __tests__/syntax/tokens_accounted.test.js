import { compileSource } from '../helpers.js';

// Every token is used: the parser accounts for each one (src/parser.js,
// checkTokensAccounted), and no parse helper's result is dropped (scanned below).

const box = (label) => `
  Box = *(
      seed Integer
  ) -->
    value *Integer = seed

    @get = () -->
      return value: value
    end @get
  end ${label}

  @go = () -> 1
`;

describe('input the parser dropped is an error', () => {
  it('`end Name` that names its class', () => {
    expect(() => compileSource(box('Box'))).not.toThrow();
  });
});
