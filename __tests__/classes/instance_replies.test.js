import { expectBehavior } from '../helpers.js';

// An instance's reply is its value wherever the caller puts it: in a field of a tuple it
// replies too, a List of records and a List mapped from them alike, as a cell of its own is.
describe('an instance\'s List reply, put in a reply\'s field', () => {
  const script = `
    type Entry(key: Text, time: Integer)
    Box = *(start Integer) -> {
      @es *List[Entry] = [Entry(key: "a", time: start)]
      @get = { @es }
      @keys = { List.map(@es) (e Entry) -> { e.key } }
    }
    b = Box(1)
    mine *List[Entry] = [Entry(key: "m", time: 2)]
    @viaGet = { return (x: b.get()) }
    @viaKeys = { return (x: b.keys()) }
    @fileCell = { return (x: mine) }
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
});
