import { expectBehavior, compileSource } from '../helpers.js';

// A local function's reply, where it's called: a tuple taken apart or forwarded, the empty one, a
// reply forwarded through two functions, and a fallback's value (`??`) as the function's value, its
// `return`, a nullable param's and a capture's, each in its typed slot; and a field of its reply,
// read as such and shown in a text.
describe("a local function's reply", () => {
  const script = `
    term Named(name: Text)
    two = () -> { return 1, k: "a" }
    @tuple = { f = () -> (5, 6); x, y = f(); return x + y }
    @empty = { f = () -> (); return ...f() }
    @twice = {
      f = () -> {
        g = () -> {
          ...t = two()
          return ...t
        }
        return ...g()
      }
      return ...f()
    }
    @fallback = {
      c *Integer = 1
      g = () -> List.last([c]) ?? 0
      r Integer = g()
      return r
    }
    @element = (n Integer) -> {
      pick = (m Integer) -> {
        xs List[Integer] = [m, 7]
        return xs[0] ?? 0
      }
      return pick(n), pick(n) + 1
    }
    @whole = (n Integer) -> { pick = (m Integer) -> [m, 7][5] ?? 9; return pick(n) }
    @nullable = { pick = (m Integer | null) -> m ?? 4; return pick(null) }
    @captured = (n Integer) -> { xs List[Integer] = [7]; pick = (i Integer) -> xs[i] ?? 0; return pick(0) }
    @field = (s Text) -> {
      named = (t Text) : Named -> Named(name: t)
      return named(s).name, "#{named(s).name}!"
    }
  `;

  it('replies each as it is', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tuple', fr: 'c' } },
      { output: { id: '1', re: 11, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'empty', fr: 'c' } },
      { output: { id: '2', re: [], to: 'c' } },
      { input: { id: '3', op: 'twice', fr: 'c' } },
      { output: { id: '3', re: [1, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '4', op: 'fallback', fr: 'c' } },
      { output: { id: '4', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { element: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: [5, 6], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '6', op: { whole: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'nullable', fr: 'c' } },
      { output: { id: '7', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '8', op: { captured: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '8', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '9', op: { field: 'a' }, ty: 'Text', fr: 'c' } },
      { output: { id: '9', re: ['a', 'a!'], ty: ['Text', 'Text'], to: 'c' } },
    );
  });
});

describe("a return of a call replying the empty tuple", () => {
  it('is refused: a tuple is placed by ...', () => {
    expect(() => compileSource(`
      @f = { g = () -> (); return g() }
    `)).toThrow();
  });
});
