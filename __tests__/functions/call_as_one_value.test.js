import { expectBehavior } from '../helpers.js';

// A call standing where one value belongs is its one value: given to a List or Text function
// (the actor's own function's, a local's, a capture's, a param's), as a size's value or the list a
// List function walks, as a tuple's slot, as a
// taken-apart `if`'s branch of one value, and on an instance in a short-circuit's right operand.
describe('a call standing as one value', () => {
  const script = `
    keys = ["a", "b"]
    top = (x Text) -> Text.before(x, ":")
    pair = () -> { return 1, 2 }
    one = () -> { return 9 }
    K = () -> *{ @xs = { return [1, 2, 3] } }
    k = K()
    @index = (l Text) -> {
      sep = ":"
      keyOf = (x Text) -> Text.before(x, sep)
      run = (f (Text) -> (Text)) -> List.index_of(keys, f(l))
      return List.index_of(keys, top(l)), List.index_of(keys, keyOf(l)), run((x Text) -> Text.before(x, ":"))
    }
    @has = (l Text) -> {
      keyOf = (x Text) -> Text.before(x, ":")
      return List.contains(keys, keyOf(l))
    }
    @concat = {
      get = (k Text) -> Text.split(k, ",")
      return List.size(List.concat(get("1,2"), get("3")))
    }
    @lists = {
      pre = (x Text) -> Text.before(x, ":")
      get = (k Text) -> Text.split(k, ",")
      nums = () -> [1, 2, 3]
      return Text.size(pre("abc:d")), List.map(get("a,bb"), (s Text) -> Text.size(s)), reduce(0, nums(), (a Integer, b Integer) -> a + b)
    }
    @slot = {
      ...t = (one(), 6)
      x, y = t
      return x + y
    }
    @branch = (m Integer) -> {
      x, ... = if (m == 0) pair() else if (m == 1) one() else 5
      return x
    }
    @right = (m Integer) -> {
      a = m == 0 or List.size(k.xs()) == 3
      b = m == 1 and List.size(k.xs()) == 3
      return a, b
    }
  `;

  it("given to a List function, as a tuple's slot, as an if's branch, in a short-circuit's right operand", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { index: 'b: 1' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: [1, 1, 1], ty: ['Integer', 'Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { has: 'b: 1' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: 'concat', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '9', op: 'lists', fr: 'c' } },
      { output: { id: '9', re: [3, [1, 2], 6], ty: ['Integer', ['%t', 'List', ['Integer', 'Integer']], 'Integer'], to: 'c' } },
      { input: { id: '4', op: 'slot', fr: 'c' } },
      { output: { id: '4', re: 15, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { branch: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: { branch: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: { branch: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '8', op: { right: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '8', re: [true, true], ty: ['Boolean', 'Boolean'], to: 'c' } },
    );
  });
});
