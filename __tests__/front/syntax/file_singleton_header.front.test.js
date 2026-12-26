import { compileTree } from '../helpers.js';

describe('file actor — actor { } only at the head of a file', () => {
  it('after a declaration', () => {
    expect(() => compileTree(`
      x = 1
      actor {
        @get = () -> 1
      }
    `)).toThrow(/a whole-file 'actor \{ … \}' must open the file/);
  });

  it('after a type', () => {
    expect(() => compileTree(`
      term Point(Integer)
      actor {
        @get = () -> 1
      }
    `)).toThrow(/a whole-file 'actor \{ … \}' must open the file/);
  });

  it('twice', () => {
    expect(() => compileTree(`
      actor {
        @get = () -> 1
      }
      actor {
        @put = () -> 1
      }
    `)).toThrow(/body must be the entire file|must open the file/);
  });
});
