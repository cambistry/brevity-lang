import { compileTree } from '../helpers.js';

describe('a function reads its request\'s fr — compile errors', () => {
  it('a field other than fr', () => {
    expect(() => compileTree('@f = (k Text)(:to) -> { return k }\n')).toThrow("'to' in the group after a function's params: it binds fields of the function's request, and the one it reads is 'fr': write '(:fr)' or '(fr: name)'");
  });

  it('a bare name', () => {
    expect(() => compileTree('@f = (k Text)(msg) -> { return k }\n')).toThrow("The group after a function's params binds fields of the function's request, and the one it reads is 'fr': write '(:fr)' or '(fr: name)'");
  });

  it('a param and the request field under one name', () => {
    expect(() => compileTree('@f = (fr Text)(:fr) -> { return fr }\n')).toThrow("'fr' is a param and the request's 'fr': name one of them differently");
  });

  it('it is not an arg: a call passes the params only', () => {
    expect(() => compileTree('who = (a Text)(:fr) -> { return fr }\n@g = { x Text = who("a", "c"); return x }\n')).toThrow("'who()' call doesn't match any function signature: (Text). Got 2 positional.");
  });
});
