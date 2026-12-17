import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Math library: built-in math functions available via Math.method() or .method()
// ═══════════════════════════════════════════════════════════════════════════════

// ── Shared script: consolidate all behaviors to reduce compilation count ─────

const script = String.raw`
    @ceilF = (x Float) -> result: Math.ceil(x)
    @ceilD = (x Decimal) -> result: Math.ceil(x)
    @floorF = (x Float) -> result: Math.floor(x)
    @floorD = (x Decimal) -> result: Math.floor(x)
    @roundF = (x Float) -> result: Math.round(x)
    @roundD = (x Decimal) -> result: Math.round(x)
    @truncF = (x Float) -> result: Math.trunc(x)
    @truncD = (x Decimal) -> result: Math.trunc(x)
    @toFloatT = (t Text) -> result: Math.to_float(t)
    @toIntegerT = (t Text) -> result: Math.to_integer(t)
    @secondOf = (t Text) -> {
      parts List[Text] = Text.split(t, " ")
      if List.size(parts) > 1 {
        n Integer = Math.to_integer(List.at(parts, 1) as Text)
        f Float = Math.to_float(List.at(parts, 1) as Text)
        return n, f
      }
      return 0, 0.0
    }
    @absI = (x Integer) -> result: Math.abs(x)
    @absF = (x Float) -> result: Math.abs(x)
    @absD = (x Decimal) -> result: Math.abs(x)
    @signI = (x Integer) -> result: Math.sign(x)
    @signF = (x Float) -> result: Math.sign(x)
    @signD = (x Decimal) -> result: Math.sign(x)
    @minI = (a Integer, b Integer) -> result: Math.min(a, b)
    @maxI = (a Integer, b Integer) -> result: Math.max(a, b)
    @minF = (a Float, b Float) -> result: Math.min(a, b)
    @maxF = (a Float, b Float) -> result: Math.max(a, b)
    @minD = (a Decimal, b Decimal) -> result: Math.min(a, b)
    @maxD = (a Decimal, b Decimal) -> result: Math.max(a, b)
    @min3I = (a Integer, b Integer, c Integer) -> result: Math.min(a, b, c)
    @max3I = (a Integer, b Integer, c Integer) -> result: Math.max(a, b, c)
    @min1I = (a Integer) -> result: Math.min(a)
    @sqrtF = (x Float) -> result: Math.sqrt(x)
    @sqrtI = (x Integer) -> result: Math.sqrt(x)
    @sqrtD = (x Decimal) -> result: Math.sqrt(x)
    @expF = (x Float) -> result: Math.exp(x)
    @expI = (x Integer) -> result: Math.exp(x)
    @expD = (x Decimal) -> result: Math.exp(x)
    @logF = (x Float) -> result: Math.log(x)
    @logI = (x Integer) -> result: Math.log(x)
    @logD = (x Decimal) -> result: Math.log(x)
    @logBase = (x Float, radix Float) -> result: Math.log(x, radix)
    @logBaseI = (x Integer, radix Integer) -> result: Math.log(x, radix)
    @logBaseD = (x Decimal, radix Decimal) -> result: Math.log(x, radix)
    @sinF  = (x Float) -> result: Math.sin(x)
    @sinI  = (x Integer) -> result: Math.sin(x)
    @sinD  = (x Decimal) -> result: Math.sin(x)
    @cosF  = (x Float) -> result: Math.cos(x)
    @cosI  = (x Integer) -> result: Math.cos(x)
    @cosD  = (x Decimal) -> result: Math.cos(x)
    @tanF  = (x Float) -> result: Math.tan(x)
    @tanI  = (x Integer) -> result: Math.tan(x)
    @tanD  = (x Decimal) -> result: Math.tan(x)
    @asinF = (x Float) -> result: Math.asin(x)
    @asinI = (x Integer) -> result: Math.asin(x)
    @asinD = (x Decimal) -> result: Math.asin(x)
    @acosF = (x Float) -> result: Math.acos(x)
    @acosI = (x Integer) -> result: Math.acos(x)
    @acosD = (x Decimal) -> result: Math.acos(x)
    @atanF = (x Float) -> result: Math.atan(x)
    @atanI = (x Integer) -> result: Math.atan(x)
    @atanD = (x Decimal) -> result: Math.atan(x)
    @atan2F = (y Float, x Float) -> result: Math.atan2(y, x)
    @atan2I = (y Integer, x Integer) -> result: Math.atan2(y, x)
    @atan2D = (y Decimal, x Decimal) -> result: Math.atan2(y, x)
    @powII = (a Integer, b Integer) -> result: Math.pow(a, b)
    @powFF = (a Float, b Float) -> result: Math.pow(a, b)
    @powDI = (a Decimal, b Integer) -> result: Math.pow(a, b)
    @powFI = (a Float, b Integer) -> result: Math.pow(a, b)
    @powIF = (a Integer, b Float) -> result: Math.pow(a, b)
    @powDF = (a Decimal, b Float) -> result: Math.pow(a, b)
    @sinhF = (x Float) -> result: Math.sinh(x)
    @sinhI = (x Integer) -> result: Math.sinh(x)
    @sinhD = (x Decimal) -> result: Math.sinh(x)
    @coshF = (x Float) -> result: Math.cosh(x)
    @coshI = (x Integer) -> result: Math.cosh(x)
    @coshD = (x Decimal) -> result: Math.cosh(x)
    @tanhF = (x Float) -> result: Math.tanh(x)
    @tanhI = (x Integer) -> result: Math.tanh(x)
    @tanhD = (x Decimal) -> result: Math.tanh(x)
    @asinhF = (x Float) -> result: Math.asinh(x)
    @asinhI = (x Integer) -> result: Math.asinh(x)
    @asinhD = (x Decimal) -> result: Math.asinh(x)
    @acoshF = (x Float) -> result: Math.acosh(x)
    @acoshI = (x Integer) -> result: Math.acosh(x)
    @acoshD = (x Decimal) -> result: Math.acosh(x)
    @atanhF = (x Float) -> result: Math.atanh(x)
    @atanhD = (x Decimal) -> result: Math.atanh(x)
    @divD = (a Decimal, b Decimal, p Integer) -> result: Math.divide(a, b, p)

    \ constants
    @getPi = () -> result: Math.pi
    @getE  = () -> result: Math.e
    @usePi = (x Float) -> result: Math.sin(Math.pi / x)

    \ dot-method syntax on ref cells
    @dotSin = { x *Float = 0.0e0; return result: x.sin }
    @dotSqrt = { x *Float = 4.0e0; return result: x.sqrt }
    @dotRound = { x *Float = 2.7e0; return result: x.round }

    \ literals in source
    @litSqrt = () -> result: Math.sqrt(4.0e0)
    @litLog  = () -> result: Math.log(1.0e0)
`;

// ─── ceil ────────────────────────────────────────────────────────────────

describe('Math.ceil', () => {
  it('ceil(2.3) = 3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ceilF: 2.3e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('ceil(-2.3) = -2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ceilF: -2.3e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -2 }, to: 'c' } },
    );
  });

  it('ceil(3.0) = 3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ceilF: 3.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('ceil(Decimal 2.7) = 3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ceilD: 2.7 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('ceil(Decimal -1.2) = -1', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ceilD: -1.2 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -1 }, to: 'c' } },
    );
  });

  it('ceil(Integer) is a compile error', () => {
    expect(() => compileSource(`
      @test = () -> result: Math.ceil(5)
    `)).toThrow();
  });
});

// ─── floor ──────────────────────────────────────────────────────────────

describe('Math.floor', () => {
  it('floor(2.7) = 2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { floorF: 2.7e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
    );
  });

  it('floor(-2.3) = -3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { floorF: -2.3e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -3 }, to: 'c' } },
    );
  });

  it('floor(3.0) = 3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { floorF: 3.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('floor(Decimal 2.7) = 2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { floorD: 2.7 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
    );
  });

  it('floor(Decimal -1.2) = -2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { floorD: -1.2 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -2 }, to: 'c' } },
    );
  });
});

// ─── round (half away from zero) ────────────────────────────────────────

describe('Math.round', () => {
  it('round(2.3) = 2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { roundF: 2.3e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
    );
  });

  it('round(2.5) = 3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { roundF: 2.5e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('round(-2.5) = -3 (half away from zero)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { roundF: -2.5e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -3 }, to: 'c' } },
    );
  });

  it('round(2.7) = 3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { roundF: 2.7e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('round(-0.5) = -1 (NOT 0, unlike JS Math.round)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { roundF: -5.0e-1 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -1 }, to: 'c' } },
    );
  });

  it('round(Decimal 2.5) = 3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { roundD: 2.5 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('round(Decimal -2.5) = -3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { roundD: -2.5 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -3 }, to: 'c' } },
    );
  });
});

// ─── trunc ──────────────────────────────────────────────────────────────

describe('Math.trunc', () => {
  it('trunc(2.7) = 2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { truncF: 2.7e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
    );
  });

  it('trunc(-2.7) = -2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { truncF: -2.7e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -2 }, to: 'c' } },
    );
  });

  it('trunc(Decimal 2.7) = 2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { truncD: 2.7 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
    );
  });

  it('trunc(Decimal -2.7) = -2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { truncD: -2.7 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -2 }, to: 'c' } },
    );
  });
});

// ─── to_float, to_integer of a Text: the number it reads as ────────────

describe('Math.to_float / Math.to_integer of a Text', () => {
  it('to_float(" 2.5 ") = 2.5', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { toFloatT: ' 2.5 ' }, 'ty': 'Text', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 2.5 }, to: 'c' } },
    );
  });

  it('to_float("4") = 4.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { toFloatT: '4' }, 'ty': 'Text', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 4.0 }, to: 'c' } },
    );
  });

  it('to_integer("15") = 15', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { toIntegerT: '15' }, 'ty': 'Text', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 15 }, to: 'c' } },
    );
  });

  it('of a list\'s element read as Text, in an if\'s block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { secondOf: 'w 12' }, 'ty': 'Text', fr: 'c' } },
      { output: { id: '1', 'ty': ['Integer', 'Float'], re: [12, 12.0], to: 'c' } },
    );
  });

  it('to_integer("-2.7") = -2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { toIntegerT: '-2.7' }, 'ty': 'Text', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -2 }, to: 'c' } },
    );
  });
});

// ─── abs ─────────────────────────────────────────────────────────────────

describe('Math.abs', () => {
  it('abs(-5) = 5 (Integer)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { absI: -5 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 5 }, to: 'c' } },
    );
  });

  it('abs(5) = 5 (Integer)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { absI: 5 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 5 }, to: 'c' } },
    );
  });

  it('abs(0) = 0 (Integer)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { absI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 0 }, to: 'c' } },
    );
  });

  it('abs(-3.14) = 3.14 (Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { absF: -3.14e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 3.14 }, to: 'c' } },
    );
  });

  it('abs(-2.5) = 2.5 (Decimal)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { absD: -2.5 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Decimal' }, re: { result: 2.5 }, to: 'c' } },
    );
  });
});

// ─── sign ────────────────────────────────────────────────────────────────

describe('Math.sign', () => {
  it('sign(42) = 1', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { signI: 42 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } },
    );
  });

  it('sign(-7) = -1', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { signI: -7 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -1 }, to: 'c' } },
    );
  });

  it('sign(0) = 0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { signI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 0 }, to: 'c' } },
    );
  });

  it('sign(3.14) = 1 (Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { signF: 3.14e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } },
    );
  });

  it('sign(-2.0) = -1 (Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { signF: -2.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -1 }, to: 'c' } },
    );
  });

  it('sign(2.5) = 1 (Decimal)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { signD: 2.5 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } },
    );
  });

  it('sign(-3.7) = -1 (Decimal)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { signD: -3.7 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -1 }, to: 'c' } },
    );
  });

  it('sign(0.0) = 0 (Decimal)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { signD: 0.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 0 }, to: 'c' } },
    );
  });
});

// ─── min / max ──────────────────────────────────────────────────────────

describe('Math.min / Math.max', () => {
  it('min(3, 7) = 3', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { minI: [3, 7] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('max(3, 7) = 7', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { maxI: [3, 7] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } },
    );
  });

  it('min(-1, 1) = -1', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { minI: [-1, 1] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: -1 }, to: 'c' } },
    );
  });

  it('min(2.5, 3.5) = 2.5 (Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { minF: [2.5e0, 3.5e0] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 2.5 }, to: 'c' } },
    );
  });

  it('max(2.5, 3.5) = 3.5 (Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { maxF: [2.5e0, 3.5e0] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 3.5 }, to: 'c' } },
    );
  });

  it('min(1.5, 2.5) = 1.5 (Decimal)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { minD: [1.5, 2.5] }, 'ty': ['Decimal', 'Decimal'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Decimal' }, re: { result: 1.5 }, to: 'c' } },
    );
  });

  it('max(1.5, 2.5) = 2.5 (Decimal)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { maxD: [1.5, 2.5] }, 'ty': ['Decimal', 'Decimal'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Decimal' }, re: { result: 2.5 }, to: 'c' } },
    );
  });

  it('min(a) = a (single arg identity)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { min1I: 42 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('min(5, 2, 8) = 2 (variadic)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { min3I: [5, 2, 8] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
    );
  });

  it('max(5, 2, 8) = 8 (variadic)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { max3I: [5, 2, 8] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 8 }, to: 'c' } },
    );
  });
});

// ─── sqrt ────────────────────────────────────────────────────────────────

describe('Math.sqrt', () => {
  it('sqrt(4.0) = 2.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sqrtF: 4.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 2.0 }, to: 'c' } },
    );
  });

  it('sqrt(2.0) ≈ 1.4142...', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sqrtF: 2.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.sqrt(2) }, to: 'c' } },
    );
  });

  it('sqrt(9) = 3.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sqrtI: 9 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 3.0 }, to: 'c' } },
    );
  });

  it('sqrt(Decimal 4.0) = 2.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sqrtD: 4.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 2.0 }, to: 'c' } },
    );
  });
});

// ─── exp / log ──────────────────────────────────────────────────────────

describe('Math.exp / Math.log', () => {
  it('exp(0.0) = 1.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { expF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('exp(1.0) = e', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { expF: 1.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.E }, to: 'c' } },
    );
  });

  it('exp(0) = 1.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { expI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('exp(Decimal 1.0) = e (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { expD: 1.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.E }, to: 'c' } },
    );
  });

  it('log(1.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { logF: 1.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('log(e) = 1.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { logF: Math.E }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('log(1) = 0.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { logI: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('log(Decimal 1.0) = 0.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { logD: 1.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('log(8.0, 2.0) ≈ 3.0 (log base 2)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { logBase: [8.0e0, 2.0e0] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.log(8) / Math.log(2) }, to: 'c' } },
    );
  });

  it('log(100.0, 10.0) ≈ 2.0 (log base 10)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { logBase: [1.0e2, 1.0e1] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.log(100) / Math.log(10) }, to: 'c' } },
    );
  });

  it('log(8, 2) ≈ 3.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { logBaseI: [8, 2] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.log(8) / Math.log(2) }, to: 'c' } },
    );
  });

  it('log(Decimal 100.0, Decimal 10.0) ≈ 2.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { logBaseD: [100.0, 10.0] }, 'ty': ['Decimal', 'Decimal'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.log(100) / Math.log(10) }, to: 'c' } },
    );
  });
});

// ─── Trigonometry ────────────────────────────────────────────────────────

describe('Math trigonometry', () => {
  it('sin(0.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sinF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('sin(0) = 0.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sinI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('sin(Decimal 0.0) = 0.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sinD: 0.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('cos(0.0) = 1.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { cosF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('cos(0) = 1.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { cosI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('cos(Decimal 0.0) = 1.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { cosD: 0.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('tan(0.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tanF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('tan(0) = 0.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tanI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('tan(Decimal 0.0) = 0.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tanD: 0.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('sin(pi/2) ≈ 1.0', async () => {
    const halfPi = Math.PI / 2;
    await expectBehavior(script,
      { input: { id: '1', op: { sinF: halfPi }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.sin(halfPi) }, to: 'c' } },
    );
  });

  it('cos(pi) ≈ -1.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { cosF: Math.PI }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.cos(Math.PI) }, to: 'c' } },
    );
  });

  it('asin(1.0) ≈ pi/2', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { asinF: 1.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.asin(1.0) }, to: 'c' } },
    );
  });

  it('asin(1) ≈ pi/2 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { asinI: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.asin(1.0) }, to: 'c' } },
    );
  });

  it('asin(Decimal 1.0) ≈ pi/2 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { asinD: 1.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.asin(1.0) }, to: 'c' } },
    );
  });

  it('acos(1.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { acosF: 1.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('acos(1) = 0.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { acosI: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('acos(Decimal 1.0) = 0.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { acosD: 1.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('atan(1.0) ≈ pi/4', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atanF: 1.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.atan(1.0) }, to: 'c' } },
    );
  });

  it('atan(0) = 0.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atanI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('atan(Decimal 1.0) ≈ pi/4 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atanD: 1.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.atan(1.0) }, to: 'c' } },
    );
  });

  it('atan2(1.0, 1.0) ≈ pi/4', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atan2F: [1.0e0, 1.0e0] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.atan2(1.0, 1.0) }, to: 'c' } },
    );
  });

  it('atan2(0.0, -1.0) ≈ pi', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atan2F: [0.0e0, -1.0e0] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.PI }, to: 'c' } },
    );
  });

  it('atan2(1, 1) ≈ pi/4 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atan2I: [1, 1] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.atan2(1, 1) }, to: 'c' } },
    );
  });

  it('atan2(Decimal 1.0, Decimal 1.0) ≈ pi/4 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atan2D: [1.0, 1.0] }, 'ty': ['Decimal', 'Decimal'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.atan2(1, 1) }, to: 'c' } },
    );
  });
});

// ─── pow ────────────────────────────────────────────────────────────────

describe('Math.pow', () => {
  it('pow(2, 10) = 1024 (Integer^Integer → Integer)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powII: [2, 10] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 1024 }, to: 'c' } },
    );
  });

  it('pow(3, 0) = 1 (Integer^0 → Integer)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powII: [3, 0] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } },
    );
  });

  it('pow(2.0, 3.0) = 8.0 (Float^Float → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powFF: [2.0e0, 3.0e0] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 8.0 }, to: 'c' } },
    );
  });

  it('pow(4.0, 0.5) = 2.0 (Float fractional exp)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powFF: [4.0e0, 5.0e-1] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 2.0 }, to: 'c' } },
    );
  });

  it('pow(2.0, -1.0) = 0.5 (Float negative exp)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powFF: [2.0e0, -1.0e0] }, 'ty': ['Float', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.5 }, to: 'c' } },
    );
  });

  it('pow(Decimal 2.5, Integer 2) = 6.25 (Decimal^Integer → Decimal)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powDI: [2.5, 2] }, 'ty': ['Decimal', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Decimal' }, re: { result: 6.25 }, to: 'c' } },
    );
  });

  it('pow(Float 2.0, Integer 3) = 8.0 (Float^Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powFI: [2.0e0, 3] }, 'ty': ['Float', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 8.0 }, to: 'c' } },
    );
  });

  it('pow(Integer 2, Float 0.5) = √2 (Integer^Float → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powIF: [2, 5.0e-1] }, 'ty': ['Integer', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.sqrt(2) }, to: 'c' } },
    );
  });

  it('pow(Decimal 4.0, Float 0.5) = 2.0 (Decimal^Float → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { powDF: [4.0, 5.0e-1] }, 'ty': ['Decimal', 'Float'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 2.0 }, to: 'c' } },
    );
  });
});

// ─── Constants ──────────────────────────────────────────────────────────

describe('Math constants', () => {
  it('Math.pi ≈ 3.14159...', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'getPi', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.PI }, to: 'c' } },
    );
  });

  it('Math.e ≈ 2.71828...', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'getE', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.E }, to: 'c' } },
    );
  });

  it('Math.sin(Math.pi / 2.0) ≈ 1.0 (used in expression)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { usePi: 2.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.sin(Math.PI / 2) }, to: 'c' } },
    );
  });
});

// ─── Hyperbolic ─────────────────────────────────────────────────────────

describe('Math hyperbolic', () => {
  it('sinh(0.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sinhF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('sinh(1.0) ≈ 1.1752...', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sinhF: 1.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.sinh(1.0) }, to: 'c' } },
    );
  });

  it('sinh(0) = 0.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sinhI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('sinh(Decimal 1.0) (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sinhD: 1.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.sinh(1.0) }, to: 'c' } },
    );
  });

  it('cosh(0.0) = 1.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { coshF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('cosh(0) = 1.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { coshI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('cosh(Decimal 0.0) = 1.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { coshD: 0.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 1.0 }, to: 'c' } },
    );
  });

  it('tanh(0.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tanhF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('tanh(0) = 0.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tanhI: 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('tanh(Decimal 0.0) = 0.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tanhD: 0.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('asinh(0.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { asinhF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('asinh(1) = 0.881... (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { asinhI: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.asinh(1) }, to: 'c' } },
    );
  });

  it('asinh(Decimal 1.0) (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { asinhD: 1.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: Math.asinh(1) }, to: 'c' } },
    );
  });

  it('acosh(1.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { acoshF: 1.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('acosh(1) = 0.0 (Integer → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { acoshI: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('acosh(Decimal 1.0) = 0.0 (Decimal → Float)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { acoshD: 1.0 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('atanh(0.0) = 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atanhF: 0.0e0 }, 'ty': 'Float', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('atanh(Decimal 0.5) ≈ 0.5493...', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { atanhD: 0.5 }, 'ty': 'Decimal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: expect.closeTo(Math.atanh(0.5), 14) }, to: 'c' } },
    );
  });
});

// ─── Dot-method syntax on ref cells ─────────────────────────────────────

describe('Dot-method syntax on ref cells', () => {
  it('x.sin works on *Float ref', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'dotSin', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });

  it('x.sqrt() works on *Float ref', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'dotSqrt', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 2.0 }, to: 'c' } },
    );
  });

  it('x.round() works on *Float ref', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'dotRound', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });
});

// ─── Math.divide (Decimal with explicit precision) ──────────────────────

describe('Math.divide', () => {
  it('divide(1.0, 3.0, 4) = 0.3333', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { divD: [1.0, 3.0, 4] }, 'ty': ['Decimal', 'Decimal', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Decimal' }, re: { result: 0.3333 }, to: 'c' } });
  });

  it('divide(1.0, 3.0, 2) = 0.33', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { divD: [1.0, 3.0, 2] }, 'ty': ['Decimal', 'Decimal', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Decimal' }, re: { result: 0.33 }, to: 'c' } });
  });

  it('divide(10.0, 3.0, 6) = 3.333333', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { divD: [10.0, 3.0, 6] }, 'ty': ['Decimal', 'Decimal', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Decimal' }, re: { result: 3.333333 }, to: 'c' } });
  });
});

// ─── Literal syntax: Math.method(literal) in source ─────────────────────

describe('Math with literals in source', () => {
  it('Math.sqrt(4.0e0) in source compiles and returns 2.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'litSqrt', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 2.0 }, to: 'c' } },
    );
  });

  it('Math.log(1.0e0) in source returns 0.0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'litLog', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Float' }, re: { result: 0.0 }, to: 'c' } },
    );
  });
});
