import { compileTree } from '../helpers.js';

describe('a service\'s function as a value — compile errors', () => {
  it('names a function of a service', () => {
    expect(() => compileTree(`
      use Echo = "./echo" as { echo (Text) -> (Text) }
      @f = () -> { g = &Echo.shout; return 1 }
    `)).toThrow("'&Echo.shout': a member's function is a service's ('&Svc.foo'), and 'Echo' has no function 'shout'");
  });

  it('the & takes the whole path, so svc.&foo is no form', () => {
    expect(() => compileTree(`
      use Echo = "./echo" as { echo (Text) -> (Text) }
      @f = () -> { g = Echo.&echo; return 1 }
    `)).toThrow();
  });
});
