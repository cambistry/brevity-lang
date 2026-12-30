import { expectBehavior } from '../helpers.js';

// A function value goes out tagged by its own type, args as well as reply, whatever the slot it
// passed through says: one declared a union of replies, one declared narrower args, one in a List
// of Anything (with a value, alone, or given to a param of one), a List held by a declared reply;
// and a lambda, its own too, in a file's function or a class's (one nested in a class too), and
// forwarded with another value.
describe('a function value, through a slot declared otherwise', () => {
  const script = `
    g5 = () -> 5
    any1 = (x Anything) -> 1
    idU = (f () -> (Integer | Text)) -> f
    narrow = (f (Integer) -> (Integer)) -> f
    @union = { return idU(&g5) }
    @args = { return narrow(&any1) }
    @inList = (n Integer) -> {
      xs List[Anything] = [(x Integer) -> x * 2, n]
      return xs
    }
    @all = (n Integer) -> {
      xs List[Anything] = [(x Integer) -> x * n]
      return xs
    }
    listOf = (xs List[Anything]) -> xs
    @given = { return listOf([(x Integer) -> x]) }
    narrowA = (f (Integer) -> (Anything)) -> f
    @own = { l = () -> 7; return idU(&l) }
    @nar = { return narrowA((x Anything) -> 2) }
    K2 = () -> *{
      @own = { l = () -> 7; return idU(&l) }
      @lam = { return idU(() -> 7) }
    }
    @ownClass = { return K2().own() }
    @lamClass = { return K2().lam() }
    @ret = (n Integer) : List[Anything] -> [(x Integer) -> x * n]
    Out = () -> *{
      In = () -> *{
        @own = { l = () -> 7; return idU(&l) }
      }
      @deep = { return In().own() }
    }
    @nested = { return Out().deep() }
    K3 = () -> *{
      @two = { l = () -> 7; return idU(&l), k: 1 }
    }
    @twoFwd = { return ...K3().two() }
  `;

  it('goes out with its own tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'union', fr: 'c' } },
      { output: { id: '1', re: '#<:~g5>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'args', fr: 'c' } },
      { output: { id: '2', re: '#<:~any1>', ty: ['%f', { args: ['Anything'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '3', op: { inList: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: ['#<:inList:@0>', 3], ty: ['%t', 'List', [['%f', { args: ['Integer'], re: ['Integer'], writes: false }], 'Integer']], to: 'c' } },
      { input: { id: '4', op: { all: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: '#<:all:@0:1>', ty: ['%t', 'List', ['%f', { args: ['Integer'], re: ['Integer'], writes: false }]], to: 'c' } },
      { input: { id: '5', op: 'given', fr: 'c' } },
      { output: { id: '5', re: '#<:given:@0>', ty: ['%t', 'List', ['%f', { args: ['Integer'], re: ['Integer'], writes: false }]], to: 'c' } },
      { input: { id: '6', op: 'own', fr: 'c' } },
      { output: { id: '6', re: '#<:own:l>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '7', op: 'nar', fr: 'c' } },
      { output: { id: '7', re: '#<:nar:@0>', ty: ['%f', { args: ['Anything'], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '8', op: 'ownClass', fr: 'c' } },
      { output: { id: '8', re: '#<:~K2:1:own:l>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '9', op: 'lamClass', fr: 'c' } },
      { output: { id: '9', re: '#<:~K2:2:lam:@0>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '10', op: { ret: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '10', re: '#<:ret:@0:1>', ty: ['%t', 'List', ['%f', { args: ['Integer'], re: ['Integer'], writes: false }]], to: 'c' } },
      { input: { id: '11', op: 'nested', fr: 'c' } },
      { output: { id: '11', re: '#<:~Out:1:~In:1:own:l>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '12', op: 'twoFwd', fr: 'c' } },
      { output: { id: '12', re: ['#<:~K3:1:two:l>', { k: 1 }], ty: [['%f', { re: ['Integer'], writes: false }], { k: 'Integer' }], to: 'c' } });
  });
});

// One held where its type admits Anything: a local, a cell, a forward through a lambda's Anything
// slots, a class's handler's param; and a class's lambda held as Anything, checked by `as` and called: one capturing a param,
// and one passed through the class's own function.
describe('a function value held as Anything', () => {
  const script = `
    g5 = () -> 5
    one = (n Integer) -> n
    both = (x Anything) -> { return x, k: x }
    held *(() -> (Anything)) = &g5
    @typed = { k () -> (Anything) = &g5; return k }
    @cell = { return held }
    @forwarded = {
      l = (b Anything) -> { return ...both(b) }
      return ...l(&one)
    }
    take = (v Anything) -> v
    C = () -> *{
      own = (v Anything) -> v
      @x = {
        g = take((k Integer) -> k + 1)
        h = g as (Integer) -> (Integer)
        return h(4)
      }
      @y = (n Integer) -> {
        g = take((k Integer) -> k + n)
        h = g as (Integer) -> (Integer)
        return h(4)
      }
      @z = {
        g = own((k Integer) -> k + 2)
        h = g as (Integer) -> (Integer)
        return h(4)
      }
    }
    P = () -> *{ @pass = (f () -> (Anything)) -> { return f } }
    p = P()
    @inClass = { return p.pass(&g5) }
    c = C()
    @x = { return c.x() }
    @y = (n Integer) -> c.y(n)
    @z = { return c.z() }
  `;

  it('goes out with its own tag, and is checked and called as what it is', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typed', fr: 'c' } },
      { output: { id: '1', re: '#<:~g5>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'cell', fr: 'c' } },
      { output: { id: '2', re: '#<:~g5>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '3', op: 'forwarded', fr: 'c' } },
      { output: { id: '3', re: ['#<:~one>', { k: '#<:~one>' }], ty: [['%f', { args: ['Integer'], re: ['Integer'], writes: false }], { k: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }] }], to: 'c' } },
      { input: { id: '7', op: 'inClass', fr: 'c' } },
      { output: { id: '7', re: '#<:~g5>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '4', op: 'x', fr: 'c' } },
      { output: { id: '4', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { y: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'z', fr: 'c' } },
      { output: { id: '6', re: 6, ty: 'Integer', to: 'c' } });
  });
});
