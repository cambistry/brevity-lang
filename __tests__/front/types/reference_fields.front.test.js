import { compileTree } from '../helpers.js';

describe('reference fields — validation', () => {
  it('rejects binding the result of a silent reference call (no value)', () => {
    expect(() => compileTree(`
      term Sink(push.: () => .)
      @go = (s: Sink) -> {
        x = s.push...
        return result: 1
      }
    `)).toThrow(/silent|no value|has no reply/i);
  });

  it('rejects invoking a plain value field as if it were a reference', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go. = (p: Point) -> { p.x! }
    `)).toThrow(/not a (function|reference|callable)|cannot call/i);
  });

  it('rejects invoking a field the type does not declare', () => {
    expect(() => compileTree(`
      term Sink(push.: () => .)
      @go. = (s: Sink) -> { s.bogus! }
    `)).toThrow(/has no field 'bogus'/);
  });
});

describe('reference fields — silent-call ordering check', () => {
  it('rejects a silent call after an awaited send', () => {
    expect(() => compileTree(`
      term Mixed(push.: () => ., check: (msg: Text) -> (ok: Boolean))
      @go = (m: Mixed) -> {
        ok: Boolean = m.check("first")
        m.push...
        return result: 1
      }
    `)).toThrow(/must precede the first awaited send/i);
  });

  it('rejects a silent call after an awaited send inside an earlier branch', () => {
    expect(() => compileTree(`
      term Mixed(push.: () => ., check: (msg: Text) -> (ok: Boolean))
      @go = (m: Mixed, flag: Boolean) -> {
        if flag { ok: Boolean = m.check("maybe") }
        m.push...
        return result: 1
      }
    `)).toThrow(/must precede the first awaited send/i);
  });
});
