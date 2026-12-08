import { expectBehavior } from '../helpers.js';

// One script for every describe but the lineal param declaration.
const script = `
  x *Integer = 0
  a *Integer = 0
  b *Integer = 0
  p *Integer = 1; q *Integer = 2

  @twoStmt! = () -->
    x <- 42; return x
  end @twoStmt!

  @threeStmt! = () -->
    a <- 1; b <- 2; return a: a, b: b
  end @threeStmt!

  @bracedFnBody! = () -->
    apply! = (v Integer) -> { a <- v; b <- v + 1; . }
    apply!(10)
    return a: a, b: b
  end @bracedFnBody!

  @launchWhile! = () -->
    bump...; repeat while (a == 0) __tick__()
    return a
  end @launchWhile!
  bump. = () -->
    a <- 1;
  end bump

  @mixedNewlines! = () -->
    a <- 5
    b <- 10; return a: a, b: b
  end @mixedNewlines!
`;

const inlineParamScript = `
  @add = (n: Integer; m: Integer) -->
    return sum: n + m
  end @add
`;

describe('semicolon — statement separator', () => {
  it('two statements on one line', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'twoStmt!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [42], to: 'c' }) },
    );
  });

  it('three statements on one line', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'threeStmt!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ a: 1, b: 2 }], to: 'c' }) },
    );
  });
});

describe('semicolon — function body', () => {
  it('braced function body with semicolons', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bracedFnBody!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ a: 10, b: 11 }], to: 'c' }) },
    );
  });

  it('function body with semicolons + launch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'launchWhile!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
    );
  });
});

describe('semicolon — params', () => {
  it('a function\'s params separated by semicolons', async () => {
    await expectBehavior(inlineParamScript,
      { input: { id: '1', op: [[{ n: 3, m: 4 }], 'add'], 'ty': [[{ n: 'Integer', m: 'Integer' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ sum: 'Integer' }], re: [{ sum: 7 }], to: 'c' } },
    );
  });
});

describe('semicolon — ref declaration', () => {
  it('ref state vars separated by semicolons', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~p' }, from: 't' } },
      { output: { id: '1', ty: ['Integer'], re: [1], to: 't' } },
      { input: { id: '2', test: { get: '~q' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [2], to: 't' } },
    );
  });
});

describe('semicolon — mixed with newlines', () => {
  it('semicolons and newlines freely mixed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixedNewlines!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ a: 5, b: 10 }], to: 'c' }) },
    );
  });
});
