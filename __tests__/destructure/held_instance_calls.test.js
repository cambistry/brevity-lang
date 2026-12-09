import { expectBehavior } from '../helpers.js';

// A destructure of a call on an instance a cell holds: the instance's reply, as a bind of it reads
// it, whatever the pattern takes. In a body, at file level, in a branch, and in a class's function
// of its own cell.
describe('a destructure of a call on an instance a cell holds', () => {
  const script = `
    Box = *(n Integer) -> {
      @get = () -> n
      @both = () -> { return n, "box" }
      @named = () -> { return count: n }
      @mixed = () -> { return n, label: "box" }
    }
    bx *Box = Box(3)
    @positional = {
      n Integer, l Text = bx.both()
      return "#{n} #{l}"
    }
    @named = {
      :count Integer = bx.named()
      return count
    }
    @mixed = {
      n Integer, :label Text = bx.mixed()
      return "#{n} #{label}"
    }
    @plain = {
      v Integer = bx.get()
      return v
    }
    fn Integer, fl Text = bx.both()
    @fileLevel = { "#{fn} #{fl}" }
    @branched = (b Boolean) -> {
      if b {
        n Integer, l Text = bx.both()
        return "#{n} #{l}"
      }
      "no"
    }
    Holder = *{
      inner *Box = Box(5)
      @show = {
        n Integer, l Text = inner.both()
        "#{n} #{l}"
      }
    }
    h = Holder()
    @inClass = { h.show() }
  `;

  it('positional, named, mixed, and a plain bind', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'positional', from: 'c' } },
      { output: { id: '1', re: ['3 box'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: 'named', from: 'c' } },
      { output: { id: '2', re: [3], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: 'mixed', from: 'c' } },
      { output: { id: '3', re: ['3 box'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: 'plain', from: 'c' } },
      { output: { id: '4', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('at file level, in a branch, and in a class\'s function of its own cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fileLevel', from: 'c' } },
      { output: { id: '1', re: ['3 box'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[true], 'branched'], ty: [['Boolean']], from: 'c' } },
      { output: { id: '2', re: ['3 box'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: 'inClass', from: 'c' } },
      { output: { id: '3', re: ['5 box'], ty: ['Text'], to: 'c' } },
    );
  });
});
