import { compileTree } from '../helpers.js';

describe('sub... — compile errors', () => {
  it('is followed by a space', () => {
    expect(() => compileTree(`
      @last *Integer = -1
      @val *Integer = 0
      @watch. = { sub...(@val, (v) -> { @last <- v }) }
    `)).toThrow("'sub...' is followed by a space: 'sub... subject, fn', or in parens 'sub(subject, fn)...'");
  });

  it('takes no parens around what it subscribes to and its function', () => {
    expect(() => compileTree(`
      @last *Integer = -1
      @val *Integer = 0
      @watch. = { sub... (@val, (v) -> { @last <- v }) }
    `)).toThrow("'sub...' takes no parens around what it subscribes to and its function: write 'sub(subject, fn)...'");
  });
});
