import { expectBehavior } from '../helpers.js';

// An instance's reply is its value wherever the caller puts it: in a field of a tuple it
// replies too, a List of records and a List mapped from them alike, as a cell of its own is.
// A read of its public cell alike: typed as the cell is; of a constructor param it publishes, as
// the param.
describe('an instance\'s List reply, put in a reply\'s field', () => {
  const script = `
    term Entry(key: Text, time: Integer)
    Box = *(start Integer, @label: Text = "y") -> {
      @es *List[Entry] = [Entry(key: "a", time: start)]
      @get = { @es }
      @keys = { List.map(@es) (e Entry) -> { e.key } }
      @n *Integer = start
    }
    b = Box(1)
    mine *List[Entry] = [Entry(key: "m", time: 2)]
    @viaGet = { return (x: b.get()) }
    @viaKeys = { return (x: b.keys()) }
    @fileCell = { return (x: mine) }
    @viaCell = { return (x: b.es) }
    @direct = { b.n }
    @param = { return b.label }
    @paramNamed = { return l: b.label }
    @paramWhole = { b.label }
  `;

  it('a List of records, a List mapped from them, and a cell of our own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaGet', from: 'c' } },
      { output: { id: '1', re: [{ x: [[{ key: 'a', time: 1 }]] }], ty: [{ x: ['%t', 'List', [':Entry']] }], to: 'c' } },
      { input: { id: '2', op: 'viaKeys', from: 'c' } },
      { output: { id: '2', re: [{ x: ['a'] }], ty: [{ x: ['%t', 'List', ['Text']] }], to: 'c' } },
      { input: { id: '3', op: 'fileCell', from: 'c' } },
      { output: { id: '3', re: [{ x: [[{ key: 'm', time: 2 }]] }], ty: [{ x: ['%t', 'List', [':Entry']] }], to: 'c' } },
    );
  });

  it('a read of a constructor param it publishes, replied, in a field and as a function\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'param', from: 'c' } },
      { output: { id: '1', re: ['y'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: 'paramNamed', from: 'c' } },
      { output: { id: '2', re: [{ l: 'y' }], ty: [{ l: 'Text' }], to: 'c' } },
      { input: { id: '3', op: 'paramWhole', from: 'c' } },
      { output: { id: '3', re: ['y'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a read of its public cell, in a field and as a function\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCell', from: 'c' } },
      { output: { id: '1', re: [{ x: [[{ key: 'a', time: 1 }]] }], ty: [{ x: ['%t', 'List', [':Entry']] }], to: 'c' } },
      { input: { id: '2', op: 'direct', from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
});

// Replied bare, the List goes out as it does in a field.
describe('an instance\'s List reply, replied bare', () => {
  const script = `
    term Entry(key: Text, time: Integer)
    Box = *(start Integer) -> {
      @es *List[Entry] = [Entry(key: "a", time: start)]
      @get = { @es }
    }
    b = Box(1)
    mine *List[Entry] = [Entry(key: "m", time: 2)]
    @bareGet = { b.get() }
    @fileBare = { mine }
  `;

  it('a List of records from an instance, and a cell of our own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bareGet', from: 'c' } },
      { output: { id: '1', re: [[[{ key: 'a', time: 1 }]]], ty: [['%t', 'List', [':Entry']]], to: 'c' } },
      { input: { id: '2', op: 'fileBare', from: 'c' } },
      { output: { id: '2', re: [[[{ key: 'm', time: 2 }]]], ty: [['%t', 'List', [':Entry']]], to: 'c' } },
    );
  });
});
