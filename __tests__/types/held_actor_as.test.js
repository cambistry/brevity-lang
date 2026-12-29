import { expectBehavior } from '../helpers.js';

// `n T = c`, `c` a name holding an actor or a value: the actor is asked for `T` (`$as`) and its
// reply checked; a value is checked (notes/codegen-decides-nothing-2026-12-22.md, rule 3).
describe('a typed bind of a name that may hold an actor', () => {
  const script = String.raw`
    use Service = "./service" as () -> *{
      ping. () => .
    } | Integer | Text

    One = () -> *{
      as Integer = () -> 1
      as Text = () -> "one"
    }
    Liar = () -> *{
      as Integer = () -> "x"
    }
    pass = (x Anything) -> x

    @child = {
      o = *One()
      w Integer = o
      return w
    }
    @here = {
      o = One()
      t Text = o
      return t
    }
    @lies = {
      o = Liar()
      w Integer = o
      return w
    }
    @remote = {
      s = Service()
      n Integer = s
      return n
    }
    @heldAnything = {
      a = pass(One())
      w Integer = a
      return w
    }
    @valueAnything = (v Anything) -> {
      w Integer = v
      return w + 1
    }
    @inBranch = (b Boolean, v Anything) -> {
      if b {
        o = One()
        w Integer = o
        return w
      }
      n Integer = v
      return n
    }
    @inLambda = (v Anything) -> {
      f = (x Anything) -> {
        o = One()
        t Text = o
        n Integer = x
        return t, n
      }
      return ...f(v)
    }
    Holder = () -> *{
      @f = (v Anything) -> {
        o = *One()
        w Integer = o
        n Integer = v
        return w + n
      }
      @g = (v Anything) -> {
        n Integer = v
        return v: n
      }
    }
    holder = Holder()
    @inClass = (v Anything) -> holder.f(v)
    @checkedInClass = (v Anything) -> ...holder.g(v)
  `;

  it('a child, and an instance made here: asked', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'child', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'here', fr: 'c' } },
      { output: { id: '2', re: 'one', ty: 'Text', to: 'c' } },
    );
  });

  it('an instance whose clause renders the wrong type: its reply checked', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lies', fr: 'c' } },
      { output: { id: '1', ex: { lies: 'as Integer: got Text' }, to: 'c' } },
    );
  });

  it('a remote instance: asked', async () => {
    await expectBehavior(script,
      { input: { id: '99', op: 'remote', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: '$new', to: './service' }) },
      { input: { id: '1', re: '#<./service:1>', ty: './service', fr: './service' } },
      { output: expect.objectContaining({ id: '2', op: { $as: 'Integer' }, ty: 'Type', to: './service:1' }) },
      { input: { id: '2', re: 42, ty: 'Integer' } },
      { output: { id: '99', re: 42, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a branch, a lambda and a class\'s function: asked, and checked', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inBranch: [true, 0] }, ty: ['Boolean', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { inBranch: [false, 'x'] }, ty: ['Boolean', 'Text'], fr: 'c' } },
      { output: { id: '2', ex: { inBranch: 'as Integer: got Text' }, to: 'c' } },
      { input: { id: '3', op: { inLambda: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: ['one', 4], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '4', op: { inClass: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 5, ty: 'Integer', to: 'c' } },
      // Unchecked, the Text would come back; a class's failure reaches its caller as an error.
      { input: { id: '5', op: { checkedInClass: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '5', ex: { checkedInClass: 'error' }, to: 'c' } },
    );
  });

  it('held as Anything: an actor asked, a value checked', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'heldAnything', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { valueAnything: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { valueAnything: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', ex: { valueAnything: 'as Integer: got Text' }, to: 'c' } },
    );
  });
});
