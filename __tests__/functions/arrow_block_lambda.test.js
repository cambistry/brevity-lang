import { compileSource, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════
// Arrow + block lambda bodies: `(e) -> { body }` and `e -> { body }` parse as a
// Function with a braced body (`onpress=(e) -> { e.stop! }`). `(e) { body }` is no
// form, and `->` with nothing before it opens nothing (body_arrow.test.js).
//
// Pure-language tests — no browser, no services.
// ═══════════════════════════════════════════════════════════════════════════

// Find the first `Function` AST node whose body references `marker` (so we pick
// the lambda under test, not the enclosing handler).

describe('arrow + block lambda — compiles end to end', () => {
  it('a block-bodied arrow lambda used as a local function compiles', () => {
    expect(() => compileSource(`
      @go = () -->
        add = (n Integer) -> { r Integer = n + 1; return out: r }
        out: v Integer = add(2)
        return result: v
      end @go
    `)).not.toThrow();
  });
});

describe('an arrow body that is an `if`', () => {
  const script = `
    count = (n Integer) -> if n == 0 { 0 } else { count(n - 1) }
    @down = () -> count(3)
    @local = {
      size = (n Integer) -> if n > 1 { "big" } else { "small" }
      return size(5)
    }
    @size = (n Integer) -> if n > 1 { "big" } else { "small" }
  `;

  it('a function\'s arrow body recurses through its branches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'down', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: 0 }) },
    );
  });

  it('a local lambda and a handler take the branch the condition picks', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: 'big' }) },
      { input: { id: '2', op: { size: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', re: 'small' }) },
    );
  });
});
