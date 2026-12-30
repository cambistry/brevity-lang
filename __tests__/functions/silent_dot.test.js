import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A silent function is named with a glued `.` (`fire.`, `@go.`) — silence is in
// the name, not a trailing `.` in the body. A silent call ends in `...`
// (fire-and-forget); right after the name the ellipsis absorbs the dot
// (`fire...`). Design: notes/silent-dot-suffix-2026-10-30.md.
// ═══════════════════════════════════════════════════════════════════════════════

describe('silent name — definition', () => {
  it('a lambda keeps its trailing `.`', () => {
    expect(() => compileSource('@go = (n Integer) -> { f = { x Integer = n . }; return n }\n'))
      .not.toThrow();
  });

  it('a lineal class still closes with a lone `.`', () => {
    expect(() => compileSource(`
      Box = *(
          seed Integer
      ) -->
        value *Integer = seed

        @get = () -->
          return value: value
        end @get
      end Box

      @go = () -> 1
    `)).not.toThrow();
  });
});

describe('silent name — invocation', () => {
  const script = `
    x *Integer = 0

    fire. = { x <- 1 }

    bump. = (n Integer) -> {
      if n > 100 {
        return
      }
      x <- n
    }

    get = { return 10 }

    add. = (k Integer) -> {
      if (k > 0) {
        x <- x + k
        add(k - 1)...
      }
    }

    addPast. = (k Integer) -> {
      if (k <= 0) { return }
      x <- x + k
      addPast(k - 1)...
    }

    @elided! = () -->
      fire...
      repeat while (x == 0) __tick__()
      return x
    end @elided!

    @withArgs! = () -->
      bump(7)...
      repeat while (x == 0) __tick__()
      return x
    end @withArgs!

    @early! = () -->
      bump(500)...
      bump(3)...
      repeat while (x == 0) __tick__()
      return x
    end @early!

    @fired! = () -->
      add(3)...
      repeat while (x < 6) __tick__()
      return x
    end @fired!

    @firedPastGuard! = () -->
      addPast(3)...
      repeat while (x < 6) __tick__()
      return x
    end @firedPastGuard!

    @firedLocal! = () -->
      more. = (k Integer) -> {
        if (k > 0) {
          x <- x + k
          more(k - 1)...
        }
      }
      more(3)...
      repeat while (x < 6) __tick__()
      return x
    end @firedLocal!
  `;

  it('`fire...` runs the silent `fire.` without waiting', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'elided!', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: 1, to: 'c' }) },
    );
  });

  it('`bump(7)...` passes args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'withArgs!', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: 7, to: 'c' }) },
    );
  });

  it('a bare `return` exits a silent function early', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'early!', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: 3, to: 'c' }) },
    );
  });

  it('a silent function fires itself', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fired!', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('a silent function fires itself past a guard', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'firedPastGuard!', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('a silent function bound in a body fires itself', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'firedLocal!', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('`fn` and `fn.` coexist; `fn...` is `fn.`', () => {
    expect(() => compileSource(`
      x *Integer = 0
      ping = { return 1 }
      ping. = { x <- 1 }
      @go! = { ping...; n Integer = ping(); return n }
    `)).not.toThrow();
  });
});

describe('silent name — on the wire', () => {
  const script = `
    x *Integer = 0

    @put. = (n Integer) -> { x <- n }
  `;

  it('a silent public handler is addressed with its dot and sends no reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'put.': 5 }, 'ty': 'Integer', fr: 'c' } },
      { input: { id: '2', test: { get: '~x' }, fr: 't' } },
      { output: { id: '2', ty: 'Integer', re: 5, to: 't' } },
    );
  });
});
