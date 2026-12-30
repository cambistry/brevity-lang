import { expectBehavior } from '../helpers.js';

// In a class, a reference to one of the file's functions (`&double`) is the file's function: as a
// value its address, rooted at the file (`#<:~double>`), and a call through it, given to a function, a
// List's sort or map, or a term's field, reaches the file. A class's tuple of the file's functions is an
// overload, as one of its own is.
describe("the file's function as a value, in a class", () => {
  const script = `
    double = (n Integer) -> n * 2
    larger = (a Integer, b Integer) -> a > b
    plus = (x Integer, i Integer) -> x + i
    take = (v Anything, k: Anything) -> v
    apply = (h (Integer) -> (Integer), n Integer) -> h(n)
    g = (x Integer) -> x
    p = (x Text) -> x
    own = { 5 }
    term R(Integer, f: () -> (Integer))
    B = () -> *{
      ov = (f (Integer, Integer) -> (Integer)) -> over([3, 3], &f)
      @value = { f = &double; return f }
      @given = { return take(&double, k: 0) }
      @called = { return apply(&double, 4) }
      @sorted = { return List.sort([3, 8], &larger) }
      @over = { return ov(&plus) }
      @field = { r = R(0, f: &own); return r.f() }
    }
    C = () -> *{
      h = (&g, &p)
      @one = { return 1 }
      @both = { return h(3), h("x") }
    }
    b = B()
    c = C()
    @value = { return b.value() }
    @given = { return b.given() }
    @called = { return b.called() }
    @sorted = { return b.sorted() }
    @over = { return b.over() }
    @field = { return b.field() }
    @one = { return c.one() }
    @both = { return ...c.both() }
  `;
  const fnTy = ['%f', { args: ['Integer'], re: ['Integer'], writes: false }];

  it('is its address, and a call through it reaches the file', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'value', fr: 'c' } },
      { output: { id: '1', re: '#<:~double>', ty: fnTy, to: 'c' } },
      { input: { id: '2', op: 'given', fr: 'c' } },
      { output: { id: '2', re: '#<:~double>', ty: fnTy, to: 'c' } },
      { input: { id: '3', op: 'called', fr: 'c' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'sorted', fr: 'c' } },
      { output: { id: '4', re: [8, 3], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '5', op: 'over', fr: 'c' } },
      { output: { id: '5', re: [3, 4], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '6', op: 'field', fr: 'c' } },
      { output: { id: '6', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'one', fr: 'c' } },
      { output: { id: '7', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '8', op: 'both', fr: 'c' } },
      { output: { id: '8', re: [3, 'x'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });
});
