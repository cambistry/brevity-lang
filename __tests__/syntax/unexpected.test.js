import { compileSource } from '../helpers.js';

// What doesn't lex or parse is reported where it fails: a character the lexer
// has no token for, a token the file level can't start anything with, a `.` a
// named function's body can't hold.

describe('unexpected input', () => {
  it('a carriage return is whitespace', () => {
    expect(() => compileSource('@f = () -> 1\r\n@g = () -> 2\r\n')).not.toThrow();
  });

  it('a `;` separates statements on one line', () => {
    expect(() => compileSource('@go = {\n  x = 1; y = 2\n  return x + y\n}\n')).not.toThrow();
  });
});

// A list's items are separated, and a comma follows an item (found by mutation.test.js).
describe('unseparated input', () => {
  it('a trailing comma is fine', () => {
    expect(() => compileSource('@f = () -> [1, 2,]\n')).not.toThrow();
  });
});

// A declaration needs its `=`. A name without one is a value, which nothing uses.
describe('a name with no `=`', () => {
  it('a subscript glued to its value', () => {
    expect(() => compileSource('@f = (xs List) -> result: xs[0]\n')).not.toThrow();
  });
});

