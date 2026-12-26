import { compileTree } from '../helpers.js';

describe('a call that doesn\'t wait for a reply', () => {
  it('a doc\'s silent function needs its `...`, as one named with a dot does', () => {
    expect(() => compileTree(`
      use Svc = "./svc" as {
        log (Text) => .
        note. (Text) => .
      }
      @go! = {
        Svc.log("x")
        return 1
      }
    `)).toThrow(/'Svc\.log' is silent — call it 'Svc\.log\(…\)\.\.\.'/);
    expect(() => compileTree(`
      use Svc = "./svc" as {
        log (Text) => .
        note. (Text) => .
      }
      @go! = {
        Svc.note.("x")
        return 1
      }
    `)).toThrow(/'Svc\.note\.' is silent/);
  });
});
