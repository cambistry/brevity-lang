import { compileTree } from '../helpers.js';

describe('as in a type construction\'s arg', () => {
  it('is judged at compile time, as an as anywhere is', () => {
    expect(() => compileTree(`
      term Ticket(status: Text, n: Integer)
      bump = (t Ticket, k Text) -> Ticket(status: t.status, n: k as Integer)
      @go = () -> 1
    `)).toThrow('Cannot render Text as Integer — no such rendering, so this \'as\' can only fail');
  });
});
