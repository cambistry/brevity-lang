import { expectBehavior } from '../helpers.js';

describe('conditional return in while — runtime', () => {
  const script = String.raw`
    \ conditional return inside repeat while — public handler
    @blockGuard = () -->
      x *Integer = 0
      repeat while x < 100 {
        x <- x + 1
        if (x > 5) { return "early" }
      }
      return "fallthrough"
    end@blockGuard

    @noTrigger = () -->
      x *Integer = 0
      repeat while x < 3 {
        x <- x + 1
        if (x > 100) { return "never" }
      }
      return "after-loop"
    end@noTrigger

    @singleLineGuard = () -->
      x *Integer = 0
      repeat while x < 100 {
        x <- x + 1
        if (x > 4) return "early-sl"
      }
      return "fallthrough"
    end@singleLineGuard

    @ifElseInWhile = () -->
      x *Integer = 0
      repeat while x < 100 {
        x <- x + 1
        if (x > 0) { return "got it" }
        else { return "impossible" }
      }
      return "unreachable"
    end@ifElseInWhile

    \ conditional return inside repeat until — public handler
    @blockGuard2 = () -->
      x *Integer = 0
      repeat until x >= 100 {
        x <- x + 1
        if (x > 7) { return "early" }
      }
      return "fallthrough"
    end@blockGuard2

    @noTrigger2 = () -->
      x *Integer = 0
      repeat until x >= 3 {
        x <- x + 1
        if (x > 100) { return "never" }
      }
      return "after-loop"
    end@noTrigger2

    @singleLine = () -->
      x *Integer = 0
      repeat until x >= 100 {
        x <- x + 1
        if (x > 6) return "sl-early"
      }
      return "fallthrough"
    end@singleLine

    \ conditional return inside repeat while — lambda
    @check = () -->
      fn = (limit Integer) -> {
        x *Integer = 0
        repeat while x < limit {
          x <- x + 1
          if (x > 3) { return "found" }
        }
        return "none"
      }
      hit Text = fn(10)
      miss Text = fn(2)
      return :hit, :miss
    end@check

    @checkSingleLine = () -->
      fn = (limit Integer) -> {
        x *Integer = 0
        repeat while x < limit {
          x <- x + 1
          if (x > 3) return "found"
        }
        return "none"
      }
      hit Text = fn(10)
      miss Text = fn(2)
      return :hit, :miss
    end@checkSingleLine

    \ conditional return inside repeat while — lineal
    @hitTest = () -->
      result Text = scan(10)
      return :result
    end@hitTest

    @missTest = () -->
      result Text = scan(2)
      return :result
    end@missTest

    @untilHit = () -->
      result Text = scanUntil(10)
      return :result
    end@untilHit

    @untilMiss = () -->
      result Text = scanUntil(2)
      return :result
    end@untilMiss

    scan = (
      limit Integer
    ) -->
      x *Integer = 0
      repeat while x < limit {
        x <- x + 1
        if (x > 3) { return "found" }
      }
      return "none"
    end#scan

    scanUntil = (
      limit Integer
    ) -->
      x *Integer = 0
      repeat until x >= limit {
        x <- x + 1
        if (x > 4) { return "found" }
      }
      return "none"
    end#scanUntil
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Conditional return inside `repeat while` — public handler bodies
  // ═══════════════════════════════════════════════════════════════════════════════

  it('conditional return inside repeat while — public handler — block-body guard short-circuits enclosing handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blockGuard', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['early'], to: 'c' }) });
  });

  it('conditional return inside repeat while — public handler — guard never triggers — falls through to post-loop reply', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'noTrigger', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['after-loop'], to: 'c' }) });
  });

  it('conditional return inside repeat while — public handler — single-line guard inside while — short-circuits', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'singleLineGuard', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: ['early-sl'], to: 'c' }) });
  });

  it('conditional return inside repeat while — public handler — if/else inside while — if branch fires on first iteration', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'ifElseInWhile', from: 'c' } },
      { output: expect.objectContaining({ id: '4', re: ['got it'], to: 'c' }) });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Conditional return inside `repeat until`
  // ═══════════════════════════════════════════════════════════════════════════════

  it('conditional return inside repeat until — public handler — block-body guard inside repeat until short-circuits', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blockGuard2', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['early'], to: 'c' }) });
  });

  it('conditional return inside repeat until — public handler — guard never triggers — falls through after loop', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'noTrigger2', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['after-loop'], to: 'c' }) });
  });

  it('conditional return inside repeat until — public handler — single-line guard inside repeat until — short-circuits', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'singleLine', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: ['sl-early'], to: 'c' }) });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Conditional return inside `repeat while` — lambda functions
  // ═══════════════════════════════════════════════════════════════════════════════

  it('conditional return inside repeat while — lambda — block-body guard inside lambda + while', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'check', from: 'c' } },
      { output: { id: '1', 'ty': [{ hit: 'Text', miss: 'Text' }], re: [{ hit: 'found', miss: 'none' }], to: 'c' } });
  });

  it('conditional return inside repeat while — lambda — single-line guard inside lambda + while', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'checkSingleLine', from: 'c' } },
      { output: { id: '2', 'ty': [{ hit: 'Text', miss: 'Text' }], re: [{ hit: 'found', miss: 'none' }], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Conditional return inside `repeat while` — lineal private functions
  // ═══════════════════════════════════════════════════════════════════════════════

  it('conditional return inside repeat while — lineal — lineal — repeat while guard fires', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'hitTest', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'found' }], to: 'c' } });
  });

  it('conditional return inside repeat while — lineal — lineal — repeat while guard never fires, falls through', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'missTest', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Text' }], re: [{ result: 'none' }], to: 'c' } });
  });

  it('conditional return inside repeat while — lineal — lineal — repeat until guard fires', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'untilHit', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Text' }], re: [{ result: 'found' }], to: 'c' } });
  });

  it('conditional return inside repeat while — lineal — lineal — repeat until guard never fires, falls through', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'untilMiss', from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Text' }], re: [{ result: 'none' }], to: 'c' } });
  });
});
