import { compileTree } from '../helpers.js';

describe('private functions — lineal forms', () => {
  it('#fn\\n<...> (private class) is a parse error', () => {
    expect(() => compileTree(`
      #thing = <value Integer> {
        @get = () -> :value
      }
      @test = () -> 1
    `)).toThrow(/private functions cannot be constructors/);
  });
});
