import { expectBehavior } from '../helpers.js';

describe('test.op — runtime', () => {
  const script = String.raw`
    \ test.op — public function
    x *Integer = 0

    @inc! = () -->
      x <- x + 1
      return :x
    end @inc!

    @get = () -> :x

    \ test.op — private function
    double = (
      n Integer
    ) -->
      return n * 2
    end double

    @call = (
      n: Integer
    ) -->
      result Integer = double(n)
      return :result
    end @call

    \ test.op — with args (shares x)
    @add! = (
      n: Integer
    ) -->
      x <- x + n
      return :x
    end @add!

    \ test.op — an untagged op is refused
    @echo = (msg: Text) -> :msg
  `;

  it('test.op — public function — dispatches public function', async () => {
    await expectBehavior(script,
      { input:  { id: '1', test: { op: 'inc!' }, from: 't' } },
      { input:  { id: '2', test: { op: 'inc!' }, from: 't' } },
      { input:  { id: '3', test: { op: 'get' }, from: 't' } },
      { output: expect.objectContaining({ id: '1', re: [{ x: 1 }] }) },
      { output: expect.objectContaining({ id: '2', re: [{ x: 2 }] }) },
      { output: expect.objectContaining({ id: '3', re: [{ x: 2 }] }) },
    );
  });

  it('test.op — private function — dispatches private function directly', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[5], '~double'], ty: [['Integer']] }, from: 't' } },
      { output: expect.objectContaining({ id: '1', re: [10] }) },
    );
  });

  it('test.op — with args — passes args to op', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[{ n: 3 }], 'add!'], ty: [[{ n: 'Integer' }]] }, from: 't' } },
      { input: { id: '2', test: { op: [[{ n: 7 }], 'add!'], ty: [[{ n: 'Integer' }]] }, from: 't' } },
      { input: { id: '3', test: { get: '~x' }, from: 't' } },
      { output: expect.objectContaining({ id: '1', re: [{ x: 3 }] }) },
      { output: expect.objectContaining({ id: '2', re: [{ x: 10 }] }) },
      { output: { id: '3', 'ty': ['Integer'], re: [10], to: 't' } },
    );
  });

  it('test.op — an op with args and no ty is refused, as from anyone', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[{ msg: 'hello' }], 'echo'] }, from: 't' } },
      { output: { id: '1', ex: { echo: 'schema_required' }, to: 't' } },
    );
  });
});
