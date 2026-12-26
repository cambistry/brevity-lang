import { compileTree } from '../helpers.js';

describe('a function given the element\'s index — compile errors', () => {
  it('takes no more params than its slot gives', () => {
    expect(() => compileTree(`@t = () -> { v List[Integer] = over([1]) (x, i, j) -> x; return v }`)).toThrow("gives its function 2 values, and it takes 3");
  });

  it('a function by reference takes no more params than its slot gives', () => {
    expect(() => compileTree(`
      f = (x Integer, i Integer, j Integer) -> x
      @t = () -> { v List[Integer] = over([1], &f); return v }
    `)).toThrow("gives its function 2 values, and 'f' takes 3");
  });

  it('its index is an Integer', () => {
    expect(() => compileTree(`@t = () -> { v List[Integer] = over([1]) (x Integer, i Text) -> x; return v }`)).toThrow("isn't a Text");
  });
});
