import { compileTree } from '../helpers.js';

describe('file-level DI — service coercion with as', () => {
  it("an as-cast's entry is named: a stray ',' before its '->' is an error", () => {
    expect(() => compileTree(`
      use Svc = "/services/generic" as { basic. () => . }

      narrow = Svc as { specialized (x: Integer) , -> (result: Integer) }

      @go = (x: Integer) -> {
        :result Integer = narrow.specialized(:x)
        return :result
      }
    `)).toThrow();
  });

  it('as-cast rejects wrong arg type', () => {
    expect(() => compileTree(`
      use Store = "/services/store" as { get (key: Text) -> (value: Text) }

      db = Store as { get (key: Text) -> (value: Text) }

      @go = {
        :value Text = db.get(key: 42)
        return :value
      }
    `)).toThrow("Type mismatch: cast 'db' constrains 'get' param 'key' to 'Text', but got 'Integer'");
  });
});

describe('file-level DI — inline constraint checks', () => {
  it('rejects call to undefined method', () => {
    expect(() => compileTree(`
      use DB = "/services/db" as { lookup (key: Text) -> (value: Text) }

      @go. = { DB.missing() }
    `)).toThrow(/has no function 'missing'/);
  });

  it('rejects wrong arg type', () => {
    expect(() => compileTree(`
      use DB = "/services/db" as { lookup (key: Text) -> (value: Text) }

      @go. = { n Integer = 42; DB.lookup(n) }
    `)).toThrow(/don't match|type/i);
  });

  it('rejects returning silent remote call', () => {
    expect(() => compileTree(`
      use Remote = "/services/remote" as { fire. (Text) => . }

      @go = () -> Remote.fire.("hi")
    `)).toThrow(/silent/);
  });
});
