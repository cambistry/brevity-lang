import { compileTree } from '../helpers.js';

// A Blob is its bytes: in \`"#{…}"\` it takes a conversion to Text, written.
describe('a Blob in "#{…}"', () => {
  it('is a compile error naming the conversions', () => {
    expect(() => compileTree(`@f = (b Blob) -> "#{b}"`))
      .toThrow('A Blob in "#{…}" is its bytes: write `b as Text` (their UTF-8), `Blob.to_hex(b)` or `Blob.to_base64(b)`');
  });

  it('whatever the Blob-typed value', () => {
    expect(() => compileTree(`@f = (t Text) -> "#{t as Blob}"`)).toThrow('A Blob in "#{…}" is its bytes');
  });
});
