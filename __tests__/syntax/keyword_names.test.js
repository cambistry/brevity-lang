import { compileSource, expectBehavior, createActor } from '../helpers.js';

// A keyword (src/lexer.js KEYWORDS) reserves only its bare name, as a keyword of the source
// grammar: nothing can be declared under it, and the error says so. Its inflected forms are
// ordinary names (`@over`, `#over`), and so is it after a dot (a member) and before a `:`
// (a key). `new`, `update` and `set` declare a class's or a type's own entries.

describe('a keyword as a bare name', () => {
  it('can\'t name a function', () => {
    expect(() => compileSource('over = (n Integer) { return n }\n@f = () -> 1\n'))
      .toThrow("'over' is a keyword and can't name a function; use '@over' or '#over' (line 1)");
  });

  it('can\'t name a cell', () => {
    expect(() => compileSource('if = 1\n@f = () -> 1\n'))
      .toThrow("'if' is a keyword and can't name a cell; use '@if' or '#if' (line 1)");
  });

  it('can\'t name a cell declared with its type', () => {
    expect(() => compileSource('over *Integer = 0\n@f = () -> 1\n'))
      .toThrow("'over' is a keyword and can't name a cell; use '@over' or '#over' (line 1)");
  });

  it('can\'t name a local', () => {
    expect(() => compileSource('@f = {\n  over = 1\n  return 1\n}\n'))
      .toThrow("'over' is a keyword and can't name a local; use '@over' or '#over' (line 2)");
  });

  it('can\'t name a param', () => {
    expect(() => compileSource('@f = (over Integer) -> 1\n'))
      .toThrow("'over' is a keyword and can't name a param; take it under another name, 'over: other' (line 1)");
  });

  it('can\'t name a type', () => {
    expect(() => compileSource('@f = () -> 1\n::over = (a: Integer)\n'))
      .toThrow("'over' is a keyword and can't name a type (line 2)");
  });

  it('can\'t be bound by a destructure\'s :name', () => {
    expect(() => compileSource('g = () -> (over: 1)\n@f = {\n  :over = g()\n  return 1\n}\n'))
      .toThrow("'over' is a keyword and can't name a local; take it under another name, 'over: other' (line 3)");
  });
});

describe('a keyword\'s inflected names, keys and members', () => {
  const script = `
    use Svc = "svc" as { over () -> (Integer) }
    @over = (n Integer) -> n + 1
    #if = (n Integer) -> n * 2
    @count *Integer = 3
    g = () -> (over: 5)
    @public = { return @over(1) }
    @private = { return #if(4) }
    @key = () -> (over: 1)
    @named = (over: n Integer) -> n + 10
    @destructured = {
      over: n = g()
      return n
    }
    @member = {
      k Integer = Svc.over()
      return k
    }
    @update = (n Integer) -> n * 3
    @viaUpdate = { return @update(2) }
  `;

  it('@over is called by its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'public', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('@over answers on the wire as over', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'over'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  it('#if is called by its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'private', from: 'c' } },
      { output: { id: '1', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a key may be a keyword: in a reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'key', from: 'c' } },
      { output: { id: '1', re: [{ over: 1 }], ty: [{ over: 'Integer' }], to: 'c' } },
    );
  });

  it('a key may be a keyword: a named param, taken under another name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ over: 2 }], 'named'], ty: [[{ over: 'Integer' }]], from: 'c' } },
      { output: { id: '1', re: [12], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a key may be a keyword: destructured under another name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', from: 'c' } },
      { output: { id: '1', re: [5], to: 'c' } },
    );
  });

  // \`update\` is also a cell's intrinsic (\`$update\`): a function of that name is one like any.
  it('@update is a function like any, here and on the wire', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaUpdate', from: 'c' } },
      { output: { id: '1', re: [6], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[4], 'update'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [12], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: '$get', to: ':count', from: 'c' } },
      { output: { id: '3', re: [3], ty: ['Integer'], to: 'c', from: ':count' } },
    );
  });

  it('a member may be a keyword', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'member', from: 'c' } },
        { output: { id: '1', op: 'over', to: 'svc', from: ':member' } },
        { input: { id: '1', re: [7], ty: ['Integer'], to: ':member' } },
        { output: { id: 'a', re: [7], ty: ['Integer'], to: 'c' } },
      ],
    });
  });
});
