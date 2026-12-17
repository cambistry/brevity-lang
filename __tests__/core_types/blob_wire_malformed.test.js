import { createActor, expectBehavior } from '../helpers.js';

// A Blob's wire form is standard padded base64, strictly (notes/blob-wire-form-2026-12-15.md):
// any other string under a `Blob` tag makes the message malformed, refused as a one-slot tuple in
// brackets is, and the actor goes on. `!!!` isn't base64; `aGk` lacks its padding; `aGl=` has a
// last digit whose unused bits aren't zero.
describe('a Blob that isn\'t base64, in a request', () => {
  const script = `
    term Pkt(data: Blob)
    id = (x Anything) -> x
    @size = (b Blob) -> Blob.size(b)
    @count = (bs List[Blob]) -> List.size(bs)
    @through = (b Blob) -> id(b)
    @pktHex = (p Pkt) -> Blob.to_hex(p.data)
  `;

  it('is refused, and the next message answered', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { size: '!!!' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '1', ex: { size: 'bad_op' }, to: 'c' } },
      { input: { id: '2', op: { size: 'aGk' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '2', ex: { size: 'bad_op' }, to: 'c' } },
      { input: { id: '3', op: { size: 'aGl=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '3', ex: { size: 'bad_op' }, to: 'c' } },
      { input: { id: '4', op: { size: 'aGk=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a List, through Anything, in a term\'s field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { count: ['aGk=', '!!!'] }, ty: ['%t', 'List', ['Blob', 'Blob']], fr: 'c' } },
      { output: { id: '1', ex: { count: 'bad_op' }, to: 'c' } },
      { input: { id: '2', op: { through: '!!!' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '2', ex: { through: 'bad_op' }, to: 'c' } },
      { input: { id: '3', op: { pktHex: { data: '!!!' } }, ty: ':Pkt', fr: 'c' } },
      { output: { id: '3', ex: { pktHex: 'bad_op' }, to: 'c' } },
      { input: { id: '4', op: { pktHex: { data: '/+4=' } }, ty: ':Pkt', fr: 'c' } },
      { output: { id: '4', re: 'ffee', ty: 'Text', to: 'c' } },
    );
  });
});

// A reply is malformed alike: the call waiting on it fails.
describe('a Blob that isn\'t base64, in a reply', () => {
  const script = `
    term Pkt(data: Blob)
    use Svc = "svc.bv" as { bytes () -> (Blob), pkt () -> (Pkt) }
    @g = {
      b Blob = Svc.bytes()
      return Blob.size(b)
    }
    @h = {
      p Pkt = Svc.pkt()
      return Blob.size(p.data)
    }
    @ok = { return 1 }
  `;

  it('fails the call waiting on it, a term\'s field alike', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'g', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'bytes' }) },
        { input: { id: '1', re: '!!!', ty: 'Blob' } },
        { output: { id: 'a', ex: { g: 'error' }, to: 'c' } },
        { input: { id: 'b', op: 'h', fr: 'c' } },
        { output: expect.objectContaining({ id: '2', op: 'pkt' }) },
        { input: { id: '2', re: { data: '!!!' }, ty: ':Pkt' } },
        { output: { id: 'b', ex: { h: 'error' }, to: 'c' } },
        { input: { id: 'c', op: 'ok', fr: 'c' } },
        { output: { id: 'c', re: 1, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});
