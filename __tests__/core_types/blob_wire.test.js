import { expectBehavior, compileSource } from '../helpers.js';

// A Blob travels as its bytes in standard padded base64, always tagged `Blob`
// (notes/blob-wire-form-2026-12-15.md): any bytes, UTF-8 or not; the empty Blob as `""`; in a
// List, a term's field and an `Anything` slot alike. `Blob as Text` reads its bytes as UTF-8, and
// fails where they aren't. `/+4=` is the bytes ff ee, which are no UTF-8.
describe('a Blob on the wire', () => {
  const script = `
    term Pkt(data: Blob)
    id = (x Anything) -> x
    @echo = (b Blob) -> b
    @size = (b Blob) -> Blob.size(b)
    @hex = (b Blob) -> Blob.to_hex(b)
    @text = (b Blob) -> b as Text
    @empty = {
      b Blob = ""
      return b
    }
    @list = { return [Blob.from_hex("ff00"), Blob.from_hex("01")] }
    @through = (b Blob) -> id(b)
    @pkt = (b Blob) -> Pkt(data: b)
    @pktHex = (p Pkt) -> Blob.to_hex(p.data)
    @same = (a Blob, b Blob) -> a == b
    @shown = (b Blob) -> "#{b as Text} #{Blob.to_hex(b)} #{Blob.to_base64(b)}"
  `;

  it('bytes that are no UTF-8, in and out', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { echo: '/+4=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '1', re: '/+4=', ty: 'Blob', to: 'c' } },
      { input: { id: '2', op: { size: '/+4=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { hex: '/+4=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '3', re: 'ffee', ty: 'Text', to: 'c' } },
    );
  });

  it('as Text: UTF-8 read, other bytes refused; in "#{…}" by a conversion', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { text: 'aGk=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '1', re: 'hi', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { text: '/+4=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '2', ex: { text: 'as Text: got Blob' }, to: 'c' } },
      { input: { id: '3', op: { shown: 'aGk=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '3', re: 'hi 6869 aGk=', ty: 'Text', to: 'c' } },
    );
  });

  it('the empty Blob, a List of them, through Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'empty', fr: 'c' } },
      { output: { id: '1', re: '', ty: 'Blob', to: 'c' } },
      { input: { id: '2', op: 'list', fr: 'c' } },
      { output: { id: '2', re: ['/wA=', 'AQ=='], ty: ['%t', 'List', ['Blob', 'Blob']], to: 'c' } },
      { input: { id: '3', op: { through: '/+4=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '3', re: '/+4=', ty: 'Blob', to: 'c' } },
    );
  });

  it('a term\'s Blob field, out and in; Blobs equal by their bytes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { pkt: '/+4=' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '1', re: { data: '/+4=' }, ty: ':Pkt', to: 'c' } },
      { input: { id: '2', op: { pktHex: { data: '/+4=' } }, ty: ':Pkt', fr: 'c' } },
      { output: { id: '2', re: 'ffee', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { same: ['/+4=', '/+4='] }, ty: ['Blob', 'Blob'], fr: 'c' } },
      { output: { id: '3', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '4', op: { same: ['/+4=', '/+8='] }, ty: ['Blob', 'Blob'], fr: 'c' } },
      { output: { id: '4', re: false, ty: 'Boolean', to: 'c' } },
    );
  });
});

// A captured cell's state carries no tag: a Blob cell's base64 is read back by the cell's type.
describe('a Blob cell, hydrated and captured', () => {
  const script = `
    data *Blob = ""
    @size = { return Blob.size(data) }
  `;

  it('its bytes as base64, both ways', async () => {
    await expectBehavior(script,
      { input: { id: '1', cam: [{ '~data': '/+4=' }, 'hydrate'], fr: 'p' } },
      { output: { id: '1', re: 'hydrate', to: 'p' } },
      { input: { id: '2', op: 'size', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', test: { get: '~data' }, fr: 't' } },
      { output: { id: '3', re: '/+4=', ty: 'Blob', to: 't' } },
      { input: { id: '4', cam: 'capture', fr: 'p' } },
      { output: { id: '4', re: { '~data': '/+4=' }, to: 'p' } },
    );
  });
});

// A Blob is its bytes: in \`"#{…}"\` it takes a conversion to Text, written.
describe('a Blob in "#{…}"', () => {
  it('is a compile error naming the conversions', () => {
    expect(() => compileSource(`@f = (b Blob) -> "#{b}"`))
      .toThrow('A Blob in "#{…}" is its bytes: write `b as Text` (their UTF-8), `Blob.to_hex(b)` or `Blob.to_base64(b)`');
  });

  it('whatever the Blob-typed value', () => {
    expect(() => compileSource(`@f = (t Text) -> "#{t as Blob}"`)).toThrow('A Blob in "#{…}" is its bytes');
  });

  it('a conversion written is Text', () => {
    expect(() => compileSource(`@f = (b Blob) -> "#{b as Text} #{Blob.to_hex(b)} #{Blob.to_base64(b)}"`)).not.toThrow();
  });
});
