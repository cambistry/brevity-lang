import { compileTree } from '../helpers.js';

describe('optional arguments — compilation', () => {
  it('positional optional must come after required positionals', () => {
    expect(() => compileTree(`
      @bad = (
        a Integer = 0
        b Integer
      ) -->
        return (a)
      end @bad
    `)).toThrow();
  });
});

// A call's args are checked against its function's params, whatever the function's name and
// however it's called: by name, `@` and `#` included, or through `self`.
describe('a call with args its function doesn\'t take', () => {
  it('to a function with no params', () => {
    expect(() => compileTree(`
      who = () -> { return "x" }
      @g = { x Text = who("c"); return x }
    `)).toThrow("'who()' call doesn't match any function signature: (). Got 1 positional.");
  });

  it('through self', () => {
    expect(() => compileTree(`
      who = () -> { return "x" }
      @g = { x Text = self.who("c"); return x }
    `)).toThrow("'who()' call doesn't match any function signature: (). Got 1 positional.");
  });

  it('to a public function', () => {
    expect(() => compileTree(`
      @who = (a Text) -> { return a }
      @g = { x Text = @who("c", "d"); return x }
    `)).toThrow("'@who()' call doesn't match any function signature: (Text). Got 2 positional.");
  });

  it('to a private function', () => {
    expect(() => compileTree(`
      #who = (a Text) -> { return a }
      @g = { x Text = #who("c", "d"); return x }
    `)).toThrow("'#who()' call doesn't match any function signature: (Text). Got 2 positional.");
  });
});
