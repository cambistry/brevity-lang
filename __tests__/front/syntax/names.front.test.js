import { compileTree } from '../helpers.js';

describe('an unbound name', () => {
  it('is not defined', () => {
    expect(() => compileTree('@f = () -> Thnig\n')).toThrow("'Thnig' is not defined (line 1)");
  });

  it('is not the host\'s', () => {
    expect(() => compileTree('@f = () -> globalThis\n')).toThrow("'globalThis' is not defined (line 1)");
  });

  it('says where it is', () => {
    expect(() => compileTree('@g = () -> 1\n\n@f = {\n  x Integer = 1\n  return x + nope\n}\n')).toThrow("'nope' is not defined (line 5)");
  });

  it('in a call', () => {
    expect(() => compileTree('@f = { return h(1) }\n')).toThrow("'h' is not defined");
  });

  it('as a receiver', () => {
    expect(() => compileTree('@f = { return w.get() }\n')).toThrow("'w' is not defined");
  });

  it('in a class', () => {
    expect(() => compileTree('W = () -> *{ @g = () -> zz }\n@f = () -> 1\n')).toThrow("'zz' is not defined");
  });

  it('a local read before its line', () => {
    expect(() => compileTree('@f = {\n  y Integer = x + 1\n  x = 2\n  return y\n}\n')).toThrow("'x' is not defined (line 2)");
  });

  it('an actor a local holds, messaged before its line', () => {
    expect(() => compileTree('C = () -> *{ @ping = () -> 1 }\n@f = {\n  r Integer = c.ping()\n  c = C()\n  return r\n}\n')).toThrow("'c' is not defined (line 3)");
  });

  it('a lambda param outside the lambda', () => {
    expect(() => compileTree('@f = {\n  g = (z Integer) -> z + 1\n  return z\n}\n')).toThrow("'z' is not defined");
  });
});

describe('an unbound name whose other form is bound', () => {
  it('the published cell', () => {
    expect(() => compileTree('@a *Integer = 1\n@f = { return a }\n')).toThrow("'a' isn't in scope — the published cell is '@a'");
  });

  it('the public function', () => {
    expect(() => compileTree('@h = () -> 1\n@f = { return h() }\n')).toThrow("'h' isn't in scope — the public function is '@h'");
  });

  it('the private function', () => {
    expect(() => compileTree('#h = () -> 1\n@f = { return h() }\n')).toThrow("'h' isn't in scope — the function is '#h'");
  });

  it('the silent function', () => {
    expect(() => compileTree('fire. = { x Integer = 1 }\n@go = {\n  fire()\n  return 1\n}\n')).toThrow("'fire' is not defined — the silent 'fire.' is called 'fire(…)...'");
  });
});
