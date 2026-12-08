import { expectBehavior, compileSource } from '../helpers.js';

describe('catch — runtime', () => {
  const script = String.raw`
    \ catch — Phase 1: bare void exit
    @simpleExit = () -->
      x *Integer = 0
      catch #done {
        x <- 1
        if (true) #done
        x <- 99
      }
      return :x
    end @simpleExit

    @whileExit = () -->
      x *Integer = 0
      catch #done {
        repeat while x < 100 {
          x <- x + 1
          if (x == 5) #done
        }
      }
      return :x
    end @whileExit

    @parenForm = () -->
      x *Integer = 0
      catch #done {
        x <- 7
        if (true) #done()
        x <- 999
      }
      return :x
    end @parenForm

    @bareInvocation = () -->
      x *Integer = 0
      catch #done {
        x <- 1
        #done
        x <- 999
      }
      return :x
    end @bareInvocation

    @nestedExit = () -->
      x *Integer = 0
      y *Integer = 0
      catch #outer {
        repeat while x < 10 {
          x <- x + 1
          if (x == 3) #outer
          repeat while y < 10 {
            y <- y + 1
          }
        }
      }
      return :x, :y
    end @nestedExit

    \ catch — Phase 2: value-carrying exit
    @found = () -->
      result Integer = catch #f {
        if (true) #f(42)
        99
      }
      return :result
    end @found

    @fallThrough = () -->
      result Integer = catch #f {
        if (false) #f(1)
        7
      }
      return :result
    end @fallThrough

    @inWhile = () -->
      x *Integer = 0
      result Integer = catch #f {
        repeat while x < 100 {
          x <- x + 1
          if (x == 5) #f(x)
        }
        0
      }
      return :result
    end @inWhile

    @directReturn = () -->
      catch #f {
        if (true) #f(123)
        0
      }
    end @directReturn

    \ catch — Phase 3: nested catch and multi-level exit
    @innerExits = () -->
      x *Integer = 0
      catch #outer {
        catch #inner {
          x <- 1
          if (true) #inner
          x <- 99
        }
        x <- x + 10
      }
      return :x
    end @innerExits

    @outerSkipsInner = () -->
      x *Integer = 0
      catch #outer {
        catch #inner {
          x <- 1
          if (true) #outer
          x <- 99
        }
        x <- 999
      }
      return :x
    end @outerSkipsInner

    @valueThroughNesting = () -->
      result Integer = catch #outer {
        catch #inner {
          if (true) #outer(7)
          0
        }
        99
      }
      return :result
    end @valueThroughNesting

    @outerCatchesNoMatchInner = () -->
      x *Integer = 0
      catch #outer {
        catch #i1 {
          if (true) #outer
        }
        catch #i2 {
          x <- 99
        }
      }
      return :x
    end @outerCatchesNoMatchInner

    \ catch — Phase 4: block-label syntax
    @blockRepeat = () -->
      x *Integer = 0
      #loop repeat while x < 100 {
        x <- x + 1
        if (x == 4) #loop
      }
      return :x
    end @blockRepeat

    @blockBrace = () -->
      x *Integer = 0
      #region {
        x <- 5
        if (true) #region
        x <- 999
      }
      return :x
    end @blockBrace

    @endLabelOk = () -->
      x *Integer = 0
      #loop repeat while x < 10 {
        x <- x + 1
        if (x == 2) #loop
      }
      end #loop
      return :x
    end @endLabelOk

    @blockValueCarrying = () -->
      result Integer = #region {
        if (true) #region(42)
        99
      }
      return :result
    end @blockValueCarrying

    @nestedBlockLabels = () -->
      x *Integer = 0
      y *Integer = 0
      #outer repeat while x < 10 {
        x <- x + 1
        y <- 0
        #inner repeat while y < 10 {
          y <- y + 1
          if (x == 3) #outer
        }
      }
      return :x, :y
    end @nestedBlockLabels
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Phase 1 — bare void catch
  //
  // Spec: notes/catch-2026-03-30.md §§1–8 (excluding §9 label references).
  // Void exits only; value-carrying form lands in Phase 2.
  // ═══════════════════════════════════════════════════════════════════════════════

  it('catch — Phase 1: bare void exit — exits a catch block from a single-line if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'simpleExit', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 1 }], to: 'c' } });
  });

  it('catch — Phase 1: bare void exit — exits from inside a repeat while loop', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'whileExit', from: 'c' } },
      { output: { id: '2', 'ty': [{ x: 'Integer' }], re: [{ x: 5 }], to: 'c' } });
  });

  it('catch — Phase 1: bare void exit — accepts the empty-paren form #label()', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'parenForm', from: 'c' } },
      { output: { id: '3', 'ty': [{ x: 'Integer' }], re: [{ x: 7 }], to: 'c' } });
  });

  it('catch — Phase 1: bare void exit — bare label invocation as a statement exits catch', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'bareInvocation', from: 'c' } },
      { output: { id: '4', 'ty': [{ x: 'Integer' }], re: [{ x: 1 }], to: 'c' } });
  });

  it('catch — Phase 1: bare void exit — exits both inner and outer loops when label targets the outer catch', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'nestedExit', from: 'c' } },
      { output: { id: '5', 'ty': [{ x: 'Integer', y: 'Integer' }], re: [{ x: 3, y: 10 }], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Phase 2 — value-carrying catch
  //
  // Spec §2.2, §3 (type safety), §7 (catch as expression).
  // ═══════════════════════════════════════════════════════════════════════════════

  it('catch — Phase 2: value-carrying exit — exits with a value via #label(expr)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'found', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } });
  });

  it('catch — Phase 2: value-carrying exit — falls through to the tail expression when label is not invoked', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'fallThrough', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } });
  });

  it('catch — Phase 2: value-carrying exit — exits a repeat-while loop carrying the current value', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'inWhile', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } });
  });

  it('catch — Phase 2: value-carrying exit — catch as the function-tail expression returns the value directly', async () => {
    // Body's tail is `catch ... { ... }` with no `->`. ImplicitReturn(CatchExpr)
    // routes through the value-carrying-catch return path.
    await expectBehavior(script,
      { input: { id: '4', op: 'directReturn', from: 'c' } },
      { output: { id: '4', re: [123], ty: ['Integer'], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Phase 3 — nested catch + multi-level exit
  //
  // Spec §4 (nested catch), §8 (scoping rules — strict shadowing already in
  // place from Phase 1).
  // ═══════════════════════════════════════════════════════════════════════════════

  it('catch — Phase 3: nested catch and multi-level exit — inner exit returns to inner catch, then outer continues', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'innerExits', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 11 }], to: 'c' } });
  });

  it('catch — Phase 3: nested catch and multi-level exit — outer label fires from inside inner catch — skips inner cleanup', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'outerSkipsInner', from: 'c' } },
      { output: { id: '2', 'ty': [{ x: 'Integer' }], re: [{ x: 1 }], to: 'c' } });
  });

  it('catch — Phase 3: nested catch and multi-level exit — value carries from inner-scope #outer through both catches', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'valueThroughNesting', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } });
  });

  it('catch — Phase 3: nested catch and multi-level exit — inner catch with non-matching label lets outer throw bubble past', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'outerCatchesNoMatchInner', from: 'c' } },
      { output: { id: '4', 'ty': [{ x: 'Integer' }], re: [{ x: 0 }], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Phase 4 — block-label loop integration
  //
  // Spec §5: `#label <construct>` is sugar for `catch #label { construct }`.
  // Optional `end #label` validates the closing label name.
  // ═══════════════════════════════════════════════════════════════════════════════

  it('catch — Phase 4: block-label syntax — block label on repeat exits the loop', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blockRepeat', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 4 }], to: 'c' } });
  });

  it('catch — Phase 4: block-label syntax — block label on a brace block acts like catch', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'blockBrace', from: 'c' } },
      { output: { id: '2', 'ty': [{ x: 'Integer' }], re: [{ x: 5 }], to: 'c' } });
  });

  it('catch — Phase 4: block-label syntax — matching end #label is consumed silently', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'endLabelOk', from: 'c' } },
      { output: { id: '4', 'ty': [{ x: 'Integer' }], re: [{ x: 2 }], to: 'c' } });
  });

  it('catch — Phase 4: block-label syntax — block-label brace form supports value-carrying exit', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'blockValueCarrying', from: 'c' } },
      { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } });
  });

  it('catch — Phase 4: block-label syntax — nested block labels support multi-level exit', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'nestedBlockLabels', from: 'c' } },
      { output: { id: '6', 'ty': [{ x: 'Integer', y: 'Integer' }], re: [{ x: 3, y: 1 }], to: 'c' } });
  });
});

// `over` and `reduce` run their body as a function, so a label inside it exits
// across that boundary to its `catch`.
describe('catch — exiting through over and reduce', () => {
  const script = `
    @overBare = () -> {
      n *Integer = 0
      xs List[Integer] = [1, 2, 3, 4, 5]
      catch #done {
        seen List[Integer] = over(xs) (x Integer) -> {
          n <- n + 1
          if (x == 3) #done
          x
        }
      }
      return n
    }
    @overValue = (limit Integer) -> {
      xs List[Integer] = [1, 2, 3, 4]
      r Integer = catch #found {
        seen List[Integer] = over(xs) (x Integer) -> {
          if (x > limit) #found(x * 10)
          x
        }
        0
      }
      return r
    }
    @reduceValue = (limit Integer) -> {
      xs List[Integer] = [1, 2, 3, 4]
      r Integer = catch #big {
        reduce(0, xs) (acc Integer, x Integer) -> {
          if (acc + x > limit) #big(acc)
          acc + x
        }
      }
      return r
    }
    @nested = () -> {
      xss List[List[Integer]] = [[1, 2], [3, 4, 5]]
      r Integer = catch #found {
        seen List[List[Integer]] = over(xss) (xs List[Integer]) -> {
          over(xs) (x Integer) -> {
            if (x == 4) #found(reduce(0, xs) (acc Integer, y Integer) -> { acc + y })
            x
          }
        }
        0
      }
      return r
    }
  `;

  it('a bare exit from over', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'overBare', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a value exit from over, and falling through it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2], 'overValue'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [30], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[9], 'overValue'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [0], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a value exit from reduce, and falling through it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'reduceValue'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[99], 'reduceValue'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [10], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a value exit from over nested in over, carrying a reduce', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', from: 'c' } },
      { output: { id: '1', re: [12], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('catch — compile errors', () => {
  it('rejects shadowing an active label', () => {
    const src = `
      @t. = () -->
        catch #a {
          catch #a { }
        }
        return
      end @t
    `;
    expect(() => compileSource(src)).toThrow(/shadows outer/);
  });

  it('rejects mixing void and value invocations of the same label', () => {
    const src = `
      @t. = () -->
        catch #m {
          if (true) #m
          if (false) #m(1)
          0
        }
        return
      end @t
    `;
    expect(() => compileSource(src)).toThrow(/Inconsistent #m/);
  });

  it('rejects mismatched end #label', () => {
    const src = `
      @t = () -->
        x *Integer = 0
        #a repeat while x < 5 {
          x <- x + 1
        }
        end #b
        return :x
      end @t
    `;
    expect(() => compileSource(src)).toThrow("'end #b' does not match opening #a");
  });
});
