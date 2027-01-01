// Wire addresses as tokens. See notes/wire-colon-separator-2026-11-14.md, which
// revises notes/at-sigil-internal-and-quoted-names-2026-11-12.md.
//
// An address is a sequence of tokens separated by `:`. A token holds any
// characters, spaces included. It is written in single quotes only when it must be:
//
//   - it contains a colon:                'bluster://n1'
//   - it starts with `'`:                 '''tis'
//   - it is empty:                        ''
//   - it starts with `=`, which heads a type form
//     (notes/wire-values-carry-their-heads-2027-01-01.md):  '=x'
//
// Inside quotes, `''` is one `'`. Outside quotes, `'` is an ordinary character
// (`Chris's-Computer`). Quoting a token that doesn't need it is an error.
//
// A leading `:` makes the address relative to its sender: `:x` is `x` under
// self, and a bare `:` is self. A parent that receives `:x` from child `c`
// rewrites it to `:c:x`; the node at the global boundary replaces the leading
// `:` with its own address and a colon (`self:x`). An address that doesn't
// start with `:` passes through unchanged.
//
// In a token list, self is `null`, and only the head may be self.
//
// These functions are also stringified into the JS runtime preamble, so each
// one stands alone: no module-level constants, and calls between them go only to
// functions listed in WIRE_TOKENS_PREAMBLE below.

// Does `token` have to be written in quotes?
export function _addr_needs_quote(token) {
  return token === '' || token.includes(':') || token.startsWith("'") || token.startsWith('=');
}

// One token as it is written in an address. `null` (self) is written as
// nothing: the address's leading `:` stands for it.
export function _addr_quote(token) {
  if (token === null) return '';
  if (typeof token !== 'string') throw new Error('wire: a token is a string');
  return _addr_needs_quote(token) ? "'" + token.replace(/'/g, "''") + "'" : token;
}

// The tokens of an address, self as `null`. Throws on a malformed address: an unclosed quote, a
// quoted token that needn't be, an empty token, or text right after a quote.
export function _addr_split(address) {
  // An actor held by its address (BvAddr) is that address.
  if (address != null && address[Symbol.for('bv.addr')] === true) address = address.address;
  if (typeof address !== 'string') throw new Error('wire: an address is a string');
  const tokens = [];
  if (address === '') return tokens;
  let i = 0;
  if (address[0] === ':') {
    tokens.push(null);
    if (address.length === 1) return tokens;
    i = 1;
  }
  for (;;) {
    let token;
    if (address[i] === "'") {
      let j = i + 1;
      token = '';
      for (;;) {
        if (j >= address.length) throw new Error(`wire: unclosed quote in ${JSON.stringify(address)}`);
        if (address[j] === "'") {
          if (address[j + 1] === "'") { token += "'"; j += 2; continue; }
          j++;
          break;
        }
        token += address[j++];
      }
      if (!_addr_needs_quote(token)) throw new Error(`wire: token ${JSON.stringify(token)} is quoted but needn't be`);
      if (j < address.length && address[j] !== ':') throw new Error(`wire: text after a closing quote in ${JSON.stringify(address)}`);
      i = j;
    } else {
      const sep = address.indexOf(':', i);
      const end = sep === -1 ? address.length : sep;
      token = address.slice(i, end);
      if (token === '') throw new Error(`wire: empty token in ${JSON.stringify(address)}`);
      i = end;
    }
    tokens.push(token);
    if (i >= address.length) return tokens;
    i++; // the separating colon
    if (i >= address.length) throw new Error(`wire: empty token in ${JSON.stringify(address)}`);
  }
}

// The address of a list of tokens. Only the head may be self (`null`).
export function _addr_join(tokens) {
  if (tokens.indexOf(null, 1) !== -1) throw new Error("wire: self is only an address's head token");
  if (tokens[0] === null) return ':' + tokens.slice(1).map(_addr_quote).join(':');
  return tokens.map(_addr_quote).join(':');
}

// Is the address relative to its sender: does it start with `:`?
export function _addr_is_relative(address) {
  return typeof address === 'string' && address.startsWith(':');
}

// A relative address as seen one hop up, by the parent of the child `name` (an
// address of one or more tokens, already written): `:x` → `:name:x`, `:` →
// `:name`. Any other address is unchanged.
export function _addr_under(address, name) {
  if (!_addr_is_relative(address)) return address;
  return ':' + name + (address === ':' ? '' : address);
}

// A relative address made global by the node `self` (an address, already
// written) at the global boundary: `:x` → `self:x`, `:` → `self`. Any other
// address is unchanged.
export function _addr_resolve(address, self) {
  if (!_addr_is_relative(address)) return address;
  return address === ':' ? self : self + address;
}

// Rewrite every `#<…>` address in a string with `f`, which maps the address
// inside the brackets. Escapes stay as they are: `\>` and `\\` inside the
// brackets, and outside them `\#<` (a literal `#<`, not an address) and `\\`.
// See notes/address-delimiter-change-plan-2026-04-23.md.
export function _addr_map_bracketed(s, f) {
  if (s != null && s[Symbol.for('bv.addr')] === true) s = s.address;
  return s.replace(/\\[\s\S]|#<((?:[^>\\]|\\[\s\S])*)>/g, (m, a) => a === undefined ? m : '#<' + f(a) + '>');
}

// An address value (`#<…>`, as in a payload) as the bare address a `to`,
// `fr` or `ty` holds: the brackets gone, and the escapes inside them (`\>`,
// `\\`) undone. Anything else is returned as it is.
export function _addr_unbracket(v) {
  if (v != null && v[Symbol.for('bv.addr')] === true) v = v.address;
  if (typeof v !== 'string' || !v.startsWith('#<') || !v.endsWith('>')) return v;
  return v.slice(2, -1).replace(/\\([\s\S])/g, '$1');
}

// Is a received message malformed in its address fields? `to` and `fr` hold a
// bare address and `ty` bare tags: an address value's `#<…>` belongs only in a
// payload. A segment `..` is the file system's, never an address's
// (notes/addresses-are-rooted-at-the-file-2026-12-19.md). A receiver rejects such a
// message and never routes it.
export function _addr_bad_address(message) {
  const bracketed = (v) => typeof v === 'string' && v.startsWith('#<');
  const upward = (v) => typeof v === 'string' && /(?:^|:)\.\.(?::|$)/.test(v);
  const anyTag = (v) => (bracketed(v) || (Array.isArray(v) ? v.some(anyTag)
    : (v !== null && typeof v === 'object' && Object.values(v).some(anyTag))));
  return bracketed(message?.to) || bracketed(message?.fr) || upward(message?.to) || upward(message?.fr) || anyTag(message?.ty);
}

// The functions above, for the JS runtime preamble.
export const WIRE_TOKENS_PREAMBLE = [
  _addr_needs_quote, _addr_quote, _addr_split, _addr_join,
  _addr_is_relative, _addr_under, _addr_resolve, _addr_map_bracketed, _addr_unbracket,
  _addr_bad_address,
].map(f => f.toString()).join('\n');

export { _addr_split as split, _addr_join as join, _addr_quote as quote, _addr_is_relative as isRelative,
  _addr_under as under, _addr_resolve as resolve, _addr_map_bracketed as mapBracketed,
  _addr_unbracket as unbracket, _addr_bad_address as badAddress };
