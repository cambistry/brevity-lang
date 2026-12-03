import { expectBehavior } from '../helpers.js';

// A bind inside a block (an `if`'s branch) is typed and read as one at a body's top level is:
// an untyped bind of a dependency's reply takes the reply's documented type, which its sends
// carry as their `ty`; and a destructure of a reply reads the one reply, awaited.
describe('binds in a block', () => {
  const script = `
    use Svc = "svc" as {
      today () -> (Text)
      take. (Text) => .
      run (Text) -> (code: Integer, err: Text)
    }

    @pass. = (b Boolean) -> {
      if b {
        t = Svc.today
        Svc.take(t)...
      }
    }

    @looped = (n Integer) -> {
      total *Integer = 0
      i *Integer = 0
      repeat while i < n {
        :code, :err = Svc.run("x")
        c Integer = code
        total <- total + c
        i <- i + 1
      }
      return total
    }

    @code = (b Boolean) -> {
      r *Integer = 0
      if b {
        :code, :err = Svc.run("x")
        c Integer = code
        r <- c
      }
      return r
    }
  `;

  it('an untyped bind of a reply in a branch takes its type, and a send carries it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'pass.'], ty: [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ op: 'today', to: 'svc' }) },
      { input: { id: '1', re: ['monday'], ty: ['Text'], from: 'svc' } },
      { output: expect.objectContaining({ op: [['monday'], 'take.'], ty: [['Text']], to: 'svc' }) },
    );
  });

  it('a destructure of a reply in a branch reads its fields from the one reply', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: [[true], 'code'], ty: [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ op: [['x'], 'run'], to: 'svc' }) },
      { input: { id: '1', re: [{ code: 3, err: '' }], ty: [{ code: 'Integer', err: 'Text' }], from: 'svc' } },
      { output: { id: '9', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a destructure of a reply in a loop\'s body reads each reply', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: [[2], 'looped'], ty: [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ op: [['x'], 'run'], to: 'svc' }) },
      { input: { id: '1', re: [{ code: 3, err: '' }], ty: [{ code: 'Integer', err: 'Text' }], from: 'svc' } },
      { output: expect.objectContaining({ op: [['x'], 'run'], to: 'svc' }) },
      { input: { id: '2', re: [{ code: 4, err: '' }], ty: [{ code: 'Integer', err: 'Text' }], from: 'svc' } },
      { output: { id: '9', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });
});
