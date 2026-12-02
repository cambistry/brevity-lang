import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Private functions (#)
//
// #name = { body }   — private, accessible only within the defining scope
// ═══════════════════════════════════════════════════════════════════════════════

// ── Compilation ──────────────────────────────────────────────────────────────

describe('private functions — compilation', () => {
  it('file-level private function compiles', () => {
    expect(() => compileSource(`
      #secret = { 42 }
      @test = () -> result: #secret()
    `)).not.toThrow();
  });

  it('private function inside named class compiles', () => {
    expect(() => compileSource(`
      T = * { #x = { 1 }; @a = () -> result: #x() }
      @test = () -> 1
    `)).not.toThrow();
  });

  it('private function inside non-class function compiles', () => {
    expect(() => compileSource(`
      @test = {
        #value = { "ten" }
        return result: (#value() + "") as Text
      }
    `)).not.toThrow();
  });
});

describe('private functions — runtime', () => {
  const script = String.raw`
    \ private functions — file-level actor — runtime
    #secret = () -> result: 42
    #greeting = () -> result: "hello"

    @testSecret = {
      result: Integer = #secret()
      return :result
    }

    @testGreeting = {
      result: Text = #greeting()
      return :result
    }

    @testCompose = {
      result: Integer = #secret()
      return result: (result + 8)
    }

    \ private functions — named class — runtime
    T = * {
      #x = { 10 }
      #y = { 20 }
      @sum = () -> result: (#x() + #y()) as Integer
    }

    @test = () -->
      t = T()
      :result Integer = t.sum()
      return :result
    end@test

    \ private functions — inside function — runtime
    @testLocal = {
      #value = { "ten" }
      return result: (#value() + "") as Text
    }

    @testLocalCompose = {
      #a = { 3 }
      #b = { 7 }
      return result: (#a() + #b()) as Integer
    }
  `;

  // ── Runtime: file-level actor ────────────────────────────────────────────────

  it('private functions — file-level actor — runtime — file-level private returns value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testSecret', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('private functions — file-level actor — runtime — file-level private returns text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testGreeting', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'hello' }], to: 'c' } },
    );
  });

  it('private functions — file-level actor — runtime — file-level private used in expression', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testCompose', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 50 }], to: 'c' } },
    );
  });

  // ── Runtime: named class ─────────────────────────────────────────────────────

  it('private functions — named class — runtime — private functions within type are callable by public functions', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'test', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 30 }], to: 'c' } },
    );
  });

  // ── Runtime: inside non-class function ───────────────────────────────────────

  it('private functions — inside function — runtime — private function scoped inside handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testLocal', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'ten' }], to: 'c' } },
    );
  });

  it('private functions — inside function — runtime — multiple private functions compose inside handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testLocalCompose', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });
});

// ── Forward references and lineal forms: one script ─────────────────────────

const laterScript = `
    @testForward = {
      result: Integer = #helper()
      return :result
    }

    #helper = () -> result: 42

    @testChained = {
      result: Integer = #step1()
      return :result
    }

    #step1 = {
      result: Integer = #step2()
      return result: (result + 1)
    }

    #step2 = () -> result: 6

    #answer = () -->
      return result: 42
    end#answer

    @testAnswer = () -->
      :result Integer = #answer()
      return :result
    end@testAnswer

    #double = (
      n Integer
    ) -->
      return result: (n * 2)
    end#double

    @testDouble = () -->
      :result Integer = #double(7)
      return :result
    end@testDouble
`;

// ── Forward references ────────────────────────────────────────────────────────

describe('private functions — forward references', () => {
  it('handler before private function definition compiles', () => {
    expect(() => compileSource(`
      @test = () -> result: #helper()
      #helper = { 42 }
    `)).not.toThrow();
  });

  it('public handler calls #fn defined after it', async () => {
    await expectBehavior(laterScript,
      { input: { id: '1', op: 'testForward', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('#fn calls another #fn defined after it', async () => {
    await expectBehavior(laterScript,
      { input: { id: '2', op: 'testChained', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } },
    );
  });
});
// ── Lineal forms ─────────────────────────────────────────────────────────────

describe('private functions — lineal forms', () => {
  it('#fn\\n=\\nbody. (parameterless lineal)', async () => {
    await expectBehavior(laterScript,
      { input: { id: '1', op: 'testAnswer', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('#fn\\n=\\nparams\\n=\\nbody. (lineal with params)', async () => {
    await expectBehavior(laterScript,
      { input: { id: '1', op: 'testDouble', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 14 }], to: 'c' } },
    );
  });

  it('#fn = body (same-line) still works', () => {
    expect(() => compileSource(`
      #answer = () -> result: 42
      @test = () -> result: #answer()
    `)).not.toThrow();
  });

  it('#fn\\n<...> (private class) is a parse error', () => {
    expect(() => compileSource(`
      #thing = <value Integer> {
        @get = () -> :value
      }
      @test = () -> 1
    `)).toThrow(/private functions cannot be constructors/);
  });
});
