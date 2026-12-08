import { expectBehavior } from '../helpers.js';

describe('Text — runtime', () => {
  const script = String.raw`
    \ Text concatenation — literals
      @concatTwo = () -->
        return result: "hello" + " world"
      end @concatTwo

      @concatThree = () -->
        return result: "a" + "b" + "c"
      end @concatThree

      @concatEmpty = () -->
        return result: "" + "hello"
      end @concatEmpty

      @concatBothEmpty = () -->
        return result: "" + ""
      end @concatBothEmpty

    \ Text concatenation — constants
      @concatConsts = () -->
        greeting Text = "hello"
        name Text = "world"
        return result: greeting + " " + name
      end @concatConsts

      @concatConstLiteral = () -->
        prefix Text = "foo"
        return result: prefix + "bar"
      end @concatConstLiteral

      @concatLiteralConst = () -->
        suffix Text = "bar"
        return result: "foo" + suffix
      end @concatLiteralConst

    \ Text concatenation — refs
      @concatRef = () -->
        a *Text = "hello"
        return result: a + " world" as Text
      end @concatRef

      @concatTwoRefs = () -->
        a *Text = "foo"
        b *Text = "bar"
        return result: a + b as Text
      end @concatTwoRefs

      @concatAfterMutate = () -->
        a *Text = "old"
        a <- "new"
        return result: a + "!" as Text
      end @concatAfterMutate

      @concatRefConst = () -->
        a *Text = "hello"
        sep Text = " "
        return result: a + sep + "world" as Text
      end @concatRefConst

    \ Text .size — ref dot access
      @basic = () -->
        t *Text = "hello"
        return result: t.size
      end @basic

      @empty = () -->
        t *Text = ""
        return result: t.size
      end @empty

      @afterMutate = () -->
        t *Text = "hi"
        t <- "goodbye"
        return result: t.size
      end @afterMutate

      @inExpr = () -->
        t *Text = "abc"
        total Integer = t.size + 10
        return result: total
      end @inExpr

      @astral = () -->
        t *Text = "😀ok"
        return result: t.size
      end @astral

      @assign = () -->
        t *Text = "hello"
        sz Integer = t.size
        return result: sz
      end @assign
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Text concatenation
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Text concatenation — literals — two literals', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'concatTwo', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'hello world' }], to: 'c' } });
  });

  it('Text concatenation — literals — three literals', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'concatThree', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Text' }], re: [{ result: 'abc' }], to: 'c' } });
  });

  it('Text concatenation — literals — empty + non-empty', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'concatEmpty', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Text' }], re: [{ result: 'hello' }], to: 'c' } });
  });

  it('Text concatenation — literals — empty + empty', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'concatBothEmpty', from: 'c' } }, { output: { id: '4', 'ty': [{ result: 'Text' }], re: [{ result: '' }], to: 'c' } });
  });

  it('Text concatenation — constants — two constants with literal between', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'concatConsts', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'hello world' }], to: 'c' } });
  });

  it('Text concatenation — constants — constant + literal', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'concatConstLiteral', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Text' }], re: [{ result: 'foobar' }], to: 'c' } });
  });

  it('Text concatenation — constants — literal + constant', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'concatLiteralConst', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Text' }], re: [{ result: 'foobar' }], to: 'c' } });
  });

  it('Text concatenation — refs — ref + literal', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'concatRef', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'hello world' }], to: 'c' } });
  });

  it('Text concatenation — refs — ref + ref', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'concatTwoRefs', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Text' }], re: [{ result: 'foobar' }], to: 'c' } });
  });

  it('Text concatenation — refs — concat after mutation uses new value', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'concatAfterMutate', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Text' }], re: [{ result: 'new!' }], to: 'c' } });
  });

  it('Text concatenation — refs — ref + constant + literal', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'concatRefConst', from: 'c' } }, { output: { id: '4', 'ty': [{ result: 'Text' }], re: [{ result: 'hello world' }], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // .size dot access on *Text refs
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Text .size — ref dot access — basic ref .size', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'basic', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } });
  });

  it('Text .size — ref dot access — empty ref .size', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'empty', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 0 }], to: 'c' } });
  });

  it('Text .size — ref dot access — .size after mutation reflects new value', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'afterMutate', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } });
  });

  it('Text .size — ref dot access — .size in arithmetic expression', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'inExpr', from: 'c' } }, { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 13 }], to: 'c' } });
  });

  it('Text .size — ref dot access — .size with astral code point — counts scalars', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'astral', from: 'c' } }, { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 3 }], to: 'c' } });
  });

  it('Text .size — ref dot access — .size assigned to typed constant', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'assign', from: 'c' } }, { output: { id: '6', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } });
  });
});
